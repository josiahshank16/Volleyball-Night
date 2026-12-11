sub init()
    m.top.backgroundColor = "0x071D42FF"
    m.top.setFocus(true)
    timer = m.top.findNode("open")
    timer.observeField("fire","openKeyboard")
    timer.control = "start"
end sub

sub openKeyboard()
    dialog = CreateObject("roSGNode","StandardKeyboardDialog")
    dialog.title = "Website image feed URL"
    dialog.message = "Use the renderer's /display/KEY/frame.jpg URL, not the website URL."
    dialog.text = m.top.initialUrl
    dialog.buttons = ["Connect","Cancel"]
    dialog.observeField("buttonSelected","chosen")
    m.keyboard = dialog
    m.top.dialog = dialog
end sub

sub chosen()
    if m.keyboard.buttonSelected = 0
        url = m.keyboard.text.Trim()
        if not ValidImageUrl(url,m.top.allowHttp)
            m.keyboard.message = "Enter the HTTPS renderer URL ending in /display/KEY/frame.jpg."
            return
        end if
        m.keyboard.close = true
        m.top.imageUrl = url
    else
        m.keyboard.close = true
    end if
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if press and key = "OK"
        openKeyboard()
        return true
    end if
    return false
end function
