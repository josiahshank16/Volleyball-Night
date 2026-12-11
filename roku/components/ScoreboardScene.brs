sub init()
    m.top.backgroundColor = "0x071D42FF"
    m.top.setFocus(true)
    m.content = m.top.findNode("content")
    m.connection = m.top.findNode("connection")
    m.health = m.top.findNode("health")
    m.health.observeField("fire", "onHealth")
    m.health.control = "start"
    m.status = "Not connected"
    m.lastJson = ""
    m.sentAt = 0.0
    m.lastReceived = CreateObject("roTimespan")
    showIntro("Connect your volleyball night", "Press OK to enter the display feed URL, or * to try the sample display.")
end sub

sub onLaunch()
    url = ""
    config = ParseJson(ReadAsciiFile("pkg:/config.json"))
    if IsMap(config)
        if IsText(config.feedUrl) then url = config.feedUrl
    end if
    registry = CreateObject("roRegistrySection", "VolleyballNight")
    if registry.Exists("feedUrl") then url = registry.Read("feedUrl")
    args = m.top.launchArgs
    if IsMap(args)
        if IsText(args.feedUrl)
            if ValidFeedUrl(args.feedUrl) then url = args.feedUrl
        end if
    end if
    if ValidFeedUrl(url)
        connect(url)
    else
        m.url = ""
    end if
end sub

sub connect(url as String)
    if m.worker <> invalid
        m.worker.unobserveField("frame")
        m.worker.unobserveField("status")
        m.worker.control = "STOP"
    end if
    m.url = url
    m.demo = false
    m.lastJson = ""
    m.sentAt = 0
    registry = CreateObject("roRegistrySection", "VolleyballNight")
    registry.Write("feedUrl", url)
    registry.Flush()
    m.worker = CreateObject("roSGNode", "LiveFeed")
    m.worker.url = url
    m.worker.observeField("frame", "onFrame")
    m.worker.observeField("status", "onFeedStatus")
    m.worker.control = "RUN"
    showIntro("Connecting to your game", "Your teams and scores will appear here.")
end sub

sub onFeedStatus()
    m.status = m.worker.status
    onHealth()
end sub

sub onFrame()
    frame = m.worker.frame
    if frame.cleared = true
        m.sentAt = 0
        m.lastJson = ""
        showIntro("Display waiting", "Open Organizer or Scorekeeper in the publishing browser.")
        return
    end if
    m.sentAt = frame.sentAt
    m.lastReceived.Mark()
    json = FormatJson(frame.data)
    if json <> m.lastJson
        m.lastJson = json
        renderDisplay(frame.data)
    end if
    onHealth()
end sub

sub onHealth()
    text = m.status
    color = "0xFFCE79FF"
    if m.demo = true
        text = "SAMPLE DISPLAY - not your live game | * connection settings"
    else if m.sentAt > 0
        nowMs = CreateObject("roDateTime").AsSeconds() * 1000#
        if nowMs - m.sentAt > 30000 or m.lastReceived.TotalMilliseconds() > 30000
            text = "STALE DISPLAY - last received scores | Keep the publishing Organizer or Scorekeeper browser open and connected."
        else if m.status = "Live"
            text = "LIVE | * connection settings"
            color = "0x80DDE1FF"
        end if
    end if
    m.connection.text = text
    m.connection.color = color
end sub

sub clearContent()
    m.content.removeChildrenIndex(m.content.getChildCount(), 0)
end sub

function panelBox(parent as Object, x as Float, y as Float, w as Float, h as Float, color = "0x103C70FF" as String) as Object
    group = parent.createChild("Group")
    group.translation = [x,y]
    group.clippingRect = [0,0,w,h]
    border = group.createChild("Rectangle")
    border.width = w
    border.height = h
    border.color = "0x327EA3FF"
    background = group.createChild("Rectangle")
    background.translation = [2,2]
    background.width = w - 4
    background.height = h - 4
    background.color = color
    return group
end function

' Use variable-size system font files. Fixed-size system font names ignore size.
' Measure actual text bounds and shrink only when the allocated rectangle is full.
function textAt(parent as Object, text as String, x as Float, y as Float, w as Float, h as Float, size as Integer, bold = false as Boolean, color = "0xECFFFFFF" as String, centered = false as Boolean) as Object
    node = parent.createChild("SimpleLabel")
    node.text = text
    node.fontUri = "font:SystemFontFile"
    if bold then node.fontUri = "font:BoldSystemFontFile"
    node.fontSize = size
    node.color = color
    node.translation = [x,y]
    bounds = node.boundingRect()
    if bounds.width > w or bounds.height > h
        factor = 1.0
        if bounds.width > w then factor = w / bounds.width
        if bounds.height * factor > h then factor = h / bounds.height
        node.fontSize = Int(size * factor)
        if node.fontSize < 8 then node.fontSize = 8
    end if
    if centered
        node.horizOrigin = "center"
        node.translation = [x + w / 2,y]
    end if
    return node
end function

sub showIntro(title as String, detail as String)
    clearContent()
    textAt(m.content, "VOLLEYBALL NIGHT", 60, 70, 1800, 55, 34, true, "0x72E9DFFF")
    textAt(m.content, title, 60, 330, 1800, 125, 82, true, "0xECFFFFFF", true)
    textAt(m.content, detail, 60, 490, 1800, 100, 35, false, "0xB1D9EEFF", true)
end sub

sub renderDisplay(data as Object)
    if not data.enabled
        showIntro("Display paused", "Ask the organizer to publish this display.")
        return
    end if
    clearContent()
    textAt(m.content, "VOLLEYBALL NIGHT", 48, 36, 1000, 35, 26, true, "0x72E9DFFF")
    title = "Tonight's games"
    if data.teams.Count() = 0 then title = "Welcome to the court"
    textAt(m.content, title, 48, 76, 1300, 64, 52, true)
    textAt(m.content, data.date, 1460, 72, 410, 48, 30, false, "0xB1D9EEFF")
    if data.teams.Count() = 0
        renderCheckin(data)
        return
    end if
    renderMatch(data)
    renderOrder(data)
    renderTeams(data.teams)
end sub

sub renderCheckin(data as Object)
    panel = panelBox(m.content,48,160,1824,850)
    textAt(panel,"Who's playing tonight?",28,24,1480,75,58,true)
    textAt(panel,data.checkedInNames.Count().ToStr() + " checked in",1470,40,320,50,32,true,"0x72E9DFFF")
    count = data.checkedInNames.Count()
    if count = 0
        textAt(panel,"Check in to see your name here. Teams are coming soon!",28,320,1768,100,46,false,"0xB1D9EEFF",true)
        return
    end if
    columns = 4
    rows = Int((count + columns - 1) / columns)
    line = 690 / rows
    size = Int(line * 0.76)
    if size > 64 then size = 64
    for i = 0 to count - 1
        col = Int(i / rows)
        row = i mod rows
        textAt(panel,data.checkedInNames[i],28 + col * 445,130 + row * line,420,line - 3,size,true)
    end for
end sub

sub renderMatch(data as Object)
    left = panelBox(m.content,48,160,420,420)
    center = panelBox(m.content,488,160,944,420)
    textAt(left,"CURRENT GAME",24,22,372,55,34,true,"0x72E9DFFF")
    current = invalid
    if data.currentGame < data.games.Count() then current = data.games[data.currentGame]
    if current = invalid
        textAt(left,"Teams ready",24,135,372,75,64,true)
        message = "Waiting for schedule"
        if data.games.Count() > 0 then message = "All games complete"
        textAt(center,message,28,170,888,90,58,true,"0xECFFFFFF",true)
        return
    end if
    textAt(left,data.teams[current.a].name,24,108,372,88,72,true)
    textAt(left,"vs",24,204,372,42,32,false,"0x72E9DFFF")
    textAt(left,data.teams[current.b].name,24,253,372,88,72,true)
    textAt(left,"Game " + (data.currentGame+1).ToStr() + " of " + data.games.Count().ToStr(),24,358,372,45,32)
    textAt(center,"SCORE",24,18,896,40,27,true,"0x72E9DFFF",true)
    sides = ["a","b"]
    if current.sidesSwapped then sides = ["b","a"]
    for i = 0 to 1
        side = sides[i]
        score = current.scoreA
        if side = "b" then score = current.scoreB
        label = PointState(current,side)
        color = "0xECFFFFFF"
        if label = "Set Point" then color = "0xFF6B78FF"
        if label = "Winner" then color = "0x69F0A6FF"
        x = 28 + i * 538
        textAt(center,data.teams[current[side]].name,x,74,350,58,48,true,"0xECFFFFFF",true)
        textAt(center,score.ToStr(),x,137,350,207,208,true,color,true)
        textAt(center,label,x,350,350,52,40,true,color,true)
    end for
    textAt(center,":",402,196,140,120,95,true,"0x72E9DFFF",true)
    textAt(center,"TO " + current.target.ToStr(),384,328,176,35,24,true,"0x72E9DFFF",true)
    textAt(center,"WIN BY 2",374,367,196,33,24,true,"0x72E9DFFF",true)
    if current.scoreA = 0 and current.scoreB = 0 and not current.finished
        banner = panelBox(m.content,80,292,1320,167,"0x125781FF")
        textAt(banner,"UP NEXT - GAME " + (data.currentGame+1).ToStr(),20,14,1280,42,30,true,"0x72E9DFFF",true)
        names = data.teams[current[sides[0]]].name + " vs " + data.teams[current[sides[1]]].name
        textAt(banner,names,28,64,1264,88,78,true,"0xECFFFFFF",true)
    end if
end sub

sub renderOrder(data as Object)
    panel = panelBox(m.content,1452,160,420,420)
    textAt(panel,"GAME ORDER",22,18,376,40,30,true,"0x72E9DFFF")
    remaining = data.games.Count() - data.currentGame
    visible = remaining
    if visible > 4 then visible = 4
    for n = 0 to visible - 1
        index = data.currentGame + n
        game = data.games[index]
        color = "0xECFFFFFF"
        if n = 0 then color = "0x72E9DFFF"
        title = (index+1).ToStr() + ". " + data.teams[game.a].name + " vs " + data.teams[game.b].name
        textAt(panel,title,22,75 + n*51,376,45,35,true,color)
    end for
    if remaining > 4 then textAt(panel,"+ " + (remaining-4).ToStr() + " more games",22,280,376,34,25,false,"0xB1D9EEFF")
    if data.currentGame > 0
        textAt(panel,"PREVIOUS GAMES",22,325,376,30,21,true,"0x72E9DFFF")
        index = data.currentGame - 1
        previous = data.games[index]
        aColor = "0xECFFFFFF"
        bColor = "0xECFFFFFF"
        if PointState(previous,"a") = "Winner" then aColor = "0x69F0A6FF"
        if PointState(previous,"b") = "Winner" then bColor = "0x69F0A6FF"
        textAt(panel,data.teams[previous.a].name + " " + previous.scoreA.ToStr(),22,367,174,35,27,true,aColor)
        textAt(panel,data.teams[previous.b].name + " " + previous.scoreB.ToStr(),212,367,186,35,27,true,bColor)
        if data.currentGame > 1 then textAt(panel,"(" + data.currentGame.ToStr() + " played)",225,326,173,28,19,false,"0xB1D9EEFF")
    end if
end sub

sub renderTeams(teams as Object)
    count = teams.Count()
    columns = count
    if columns > 4 then columns = 4
    rows = Int((count + columns - 1) / columns)
    width = (1824 - (columns-1)*18) / columns
    height = (430 - (rows-1)*16) / rows
    colors = ["0x62D6F5FF","0xFFC778FF","0xBD9BFFFF","0x6CE2AAFF"]
    for i = 0 to count-1
        team = teams[i]
        col = i mod columns
        row = Int(i / columns)
        panel = panelBox(m.content,48+col*(width+18),598+row*(height+16),width,height)
        bar = panel.createChild("Rectangle")
        bar.translation = [22,16]
        bar.width = 90
        bar.height = 6
        bar.color = colors[i mod 4]
        headerSize = Int(height * .15)
        if headerSize > 54 then headerSize = 54
        textAt(panel,team.name,22,30,width-44,headerSize+12,headerSize,true)
        names = []
        for each name in team.players
            names.Push(name)
        end for
        for subIndex = 1 to team.subs
            names.Push("SUB")
        end for
        if names.Count() > 0
            top = headerSize + height * 0.12
            line = (height-top-15) / names.Count()
            size = Int(line*.80)
            if size > 46 then size = 46
            for j = 0 to names.Count()-1
                textAt(panel,names[j],22,top+j*line,width-44,line-2,size,true)
            end for
        end if
    end for
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key = "OK"
        showKeyboard()
        return true
    else if key = "options"
        showOptions()
        return true
    end if
    return false
end function

sub showKeyboard()
    dialog = CreateObject("roSGNode","StandardKeyboardDialog")
    dialog.title = "Volleyball display feed URL"
    dialog.message = "Use the feed URL from Organizer > Setup > Roku display."
    dialog.buttons = ["Connect","Cancel"]
    if IsText(m.url) then dialog.text = m.url
    dialog.observeField("buttonSelected","onKeyboardButton")
    m.keyboard = dialog
    m.top.dialog = dialog
end sub

sub onKeyboardButton()
    if m.keyboard.buttonSelected = 0
        url = m.keyboard.text.Trim()
        if not ValidFeedUrl(url)
            m.keyboard.message = "Enter the HTTPS Firebase display feed URL ending in .json, not the website URL."
            return
        end if
        m.keyboard.close = true
        connect(url)
    else
        m.keyboard.close = true
    end if
end sub

sub showOptions()
    dialog = CreateObject("roSGNode","Dialog")
    dialog.title = "Volleyball Night"
    dialog.buttons = ["Change feed URL","Reconnect","View sample display","Close"]
    dialog.observeField("buttonSelected","onOptionsButton")
    m.options = dialog
    m.top.dialog = dialog
end sub

sub onOptionsButton()
    selected = m.options.buttonSelected
    m.options.close = true
    if selected = 0
        showKeyboard()
    else if selected = 1
        if IsText(m.url)
            if ValidFeedUrl(m.url) then connect(m.url)
        end if
    else if selected = 2
        if m.worker <> invalid
            m.worker.unobserveField("frame")
            m.worker.unobserveField("status")
            m.worker.control = "STOP"
        end if
        m.demo = true
        m.sentAt = 0
        sample = ParseJson(ReadAsciiFile("pkg:/sample-display.json"))
        renderDisplay(sample)
        onHealth()
    end if
end sub
