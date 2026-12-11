sub Main(args as Dynamic)
    config = ParseJson(ReadAsciiFile("pkg:/config.json"))
    allowHttp = config.allowHttp = true
    fps = 4
    if config.fps >= 1 and config.fps <= 10 then fps = Int(config.fps)
    registry = CreateObject("roRegistrySection","VolleyballWebViewer")
    url = config.imageUrl
    if registry.Exists("imageUrl") then url = registry.Read("imageUrl")
    if type(args) = "roAssociativeArray"
        if ValidImageUrl(args.imageUrl,allowHttp) then url = args.imageUrl
    end if
    configure = not ValidImageUrl(url,allowHttp)
    while true
        if configure
            url = ConfigureViewer(url,allowHttp)
            if url = "" then return
        end if
        registry.Write("imageUrl",url)
        registry.Flush()
        action = RunViewer(url,fps)
        if action <> "configure" then return
        configure = true
    end while
end sub

function ConfigureViewer(initialUrl as Dynamic, allowHttp as Boolean) as String
    port = CreateObject("roMessagePort")
    screen = CreateObject("roSGScreen")
    screen.SetMessagePort(port)
    scene = screen.CreateScene("ConnectionScene")
    if type(initialUrl) = "String" or type(initialUrl) = "roString" then scene.initialUrl = initialUrl
    scene.allowHttp = allowHttp
    scene.ObserveField("imageUrl",port)
    screen.Show()
    while true
        event = wait(0,port)
        if type(event) = "roSGNodeEvent"
            url = event.GetData()
            if ValidImageUrl(url,allowHttp)
                screen.Close()
                return url
            end if
        else if type(event) = "roSGScreenEvent"
            if event.IsScreenClosed() then return ""
        end if
    end while
end function

function RunViewer(url as String, fps as Integer) as String
    ' Double buffering presents a completed image without a black frame between downloads.
    screen = CreateObject("roScreen",true,1280,720)
    port = CreateObject("roMessagePort")
    screen.SetMessagePort(port)
    screen.SetAlphaEnable(false)
    font = CreateObject("roFontRegistry").GetDefaultFont(25,false,false)
    fs = CreateObject("roFileSystem")
    clock = CreateObject("roTimespan")
    clock.Mark()
    lastFrame = invalid
    transfer = invalid
    inFlight = false
    nextAt = 0
    startedAt = 0
    lastGood = -1
    failures = 0
    counter = 0
    warning = "Connecting to your TV webpage..."
    DrawWebFrame(screen,lastFrame,warning,font)
    while true
        event = wait(10,port)
        nowMs = clock.TotalMilliseconds()
        if type(event) = "roUniversalControlEvent"
            key = event.GetInt()
            if key = 0 or key = 10
                if inFlight then transfer.AsyncCancel()
                if key = 10 then return "configure"
                return "exit"
            end if
        else if type(event) = "roUrlEvent"
            if inFlight
                if event.GetSourceIdentity() = transfer.GetIdentity() and event.GetInt() = 1
                    inFlight = false
                    valid = false
                    code = event.GetResponseCode()
                    if code = 200
                        headers = event.GetResponseHeaders()
                        if ValidFrameHeaders(headers)
                            info = fs.Stat(file)
                            if info <> invalid
                                if info.size > 0 and info.size <= 3000000
                                    candidate = CreateObject("roBitmap",file)
                                    if candidate <> invalid
                                        ' Bound dimensions before retaining this frame.
                                        if candidate.GetWidth() <= 1920 and candidate.GetHeight() <= 1080
                                            lastFrame = candidate
                                            valid = true
                                        end if
                                    end if
                                end if
                            end if
                        end if
                    end if
                    if valid
                        lastGood = nowMs
                        failures = 0
                        warning = ""
                        DrawWebFrame(screen,lastFrame,warning,font)
                        nextAt = startedAt + Int(1000/fps)
                    else
                        failures = failures + 1
                        warning = "Website feed unavailable - showing last received image. Retrying..."
                        if code = 401 or code = 403 or code = 404 then warning = "Check the image feed URL. Press * to change it."
                        DrawWebFrame(screen,lastFrame,warning,font)
                        nextAt = nowMs + 1000
                    end if
                    candidate = invalid
                    transfer = invalid
                    fs.Delete(file)
                end if
            end if
        end if
        if inFlight and nowMs-startedAt > 8000
            transfer.AsyncCancel()
            transfer = invalid
            inFlight = false
            nextAt = nowMs + 1000
            warning = "Connection timed out - showing last received image. Retrying..."
            DrawWebFrame(screen,lastFrame,warning,font)
        end if
        if lastGood >= 0 and nowMs-lastGood > 3000 and warning = ""
            warning = "STALE DISPLAY - waiting for a fresh website image."
            DrawWebFrame(screen,lastFrame,warning,font)
        end if
        if not inFlight and nowMs >= nextAt
            counter = counter + 1
            file = "tmp:/volleyball-web-" + (counter mod 2).ToStr() + ".jpg"
            transfer = CreateObject("roUrlTransfer")
            transfer.SetMessagePort(port)
            transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
            transfer.AddHeader("Accept","image/jpeg")
            transfer.AddHeader("Cache-Control","no-cache")
            transfer.SetUrl(url + "?_frame=" + nowMs.ToStr() + "-" + counter.ToStr())
            startedAt = nowMs
            inFlight = transfer.AsyncGetToFile(file)
            if not inFlight
                transfer = invalid
                nextAt = nowMs+1000
                warning = "Unable to request the website image. Retrying..."
                DrawWebFrame(screen,lastFrame,warning,font)
            end if
        end if
    end while
end function

sub DrawWebFrame(screen as Object, bitmap as Dynamic, warning as String, font as Object)
    screen.Clear(&h071D42FF)
    if bitmap <> invalid
        fit = FittedImage(bitmap.GetWidth(),bitmap.GetHeight())
        screen.DrawScaledObject(fit.x,fit.y,fit.scale,fit.scale,bitmap)
    end if
    if warning <> ""
        screen.DrawRect(0,0,1280,62,&h071D42FF)
        screen.DrawText(warning,&hFFD18AFF,24,18,font)
    end if
    screen.SwapBuffers()
end sub
