sub init()
    m.top.functionName = "runFeed"
end sub

sub runFeed()
    version = CreateObject("roDeviceInfo").GetOSVersion()
    if Val(version.major) < 16
        m.top.status = "Roku OS 16 is required. Update this TV, then reopen the app."
        return
    end if
    if not ValidFeedUrl(m.top.url)
        m.top.status = "Invalid display feed URL. Press * to change the connection."
        return
    end if
    port = CreateObject("roMessagePort")
    backoff = 1000
    envelope = invalid
    streamUrl = m.top.url
    redirects = 0
    while true
        redirected = false
        m.top.status = "Connecting to live display..."
        transfer = CreateObject("roUrlTransfer")
        transfer.SetMessagePort(port)
        transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
        transfer.SetUrl(streamUrl)
        transfer.AddHeader("Accept", "text/event-stream")
        transfer.RetainBodyOnError(true)
        if not transfer.AsyncGetSSEvents()
            m.top.status = "Unable to start live connection. Retrying..."
        else
            idle = CreateObject("roTimespan")
            idle.Mark()
            ended = false
            while not ended
                event = wait(1000, port)
                if type(event) = "roSSEvent"
                    if event.GetSourceIdentity() = transfer.GetIdentity()
                        idle.Mark()
                        kind = event.GetEvent()
                        if kind = "cancel" or kind = "auth_revoked"
                            transfer.AsyncCancel()
                            m.top.status = "Display access denied. Check the Realtime Database rules. Press * to reconnect."
                            return
                        end if
                        if kind = "put" or kind = "patch"
                            packet = ParseJson(event.GetData())
                            nextEnvelope = ApplyFeedEvent(envelope, kind, packet)
                            data = DecodeFrame(nextEnvelope)
                            if data <> invalid
                                envelope = nextEnvelope
                                m.top.frame = {data: data, sentAt: envelope.sentAt}
                                m.top.status = "Live"
                                backoff = 1000
                                redirects = 0
                            else
                                ' A removed, disabled, or invalid feed must never look live.
                                m.top.frame = {cleared: true}
                                m.top.status = "Waiting for a valid published display."
                                envelope = invalid
                            end if
                        end if
                    end if
                else if type(event) = "roUrlEvent"
                    if event.GetSourceIdentity() = transfer.GetIdentity()
                        if event.GetInt() = 1
                            code = event.GetResponseCode()
                            if code = 307
                                headers = event.GetResponseHeaders()
                                location = headers.Lookup("location")
                                if location = invalid then location = headers.Lookup("Location")
                                if not ValidRedirectUrl(location, m.top.url) or redirects >= 5
                                    m.top.status = "The display server returned an invalid redirect. Press * to reconnect."
                                    return
                                end if
                                streamUrl = location
                                redirects = redirects + 1
                                redirected = true
                            end if
                            if code = 401 or code = 403
                                m.top.status = "Display access denied. Check the database rules. Press * to reconnect."
                                return
                            end if
                            ended = true
                        end if
                    end if
                end if
                if idle.TotalMilliseconds() > 45000
                    transfer.AsyncCancel()
                    ended = true
                end if
            end while
            if not redirected then m.top.status = "Connection lost. Reconnecting..."
        end if
        ' Only reconnects wait; score changes have no polling timer.
        if not redirected
            wait(backoff, port)
            backoff = backoff * 2
            if backoff > 15000 then backoff = 15000
        end if
    end while
end sub
