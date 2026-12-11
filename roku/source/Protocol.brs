' Shared pure functions: testable without SceneGraph or a physical Roku.
function IsMap(value as Dynamic) as Boolean
    return GetInterface(value, "ifAssociativeArray") <> invalid
end function

function IsList(value as Dynamic) as Boolean
    return GetInterface(value, "ifArray") <> invalid
end function

function IsText(value as Dynamic) as Boolean
    return type(value) = "String" or type(value) = "roString"
end function

function IsNumber(value as Dynamic) as Boolean
    name = type(value)
    return name = "Integer" or name = "roInt" or name = "Float" or name = "roFloat" or name = "Double" or name = "roDouble" or name = "LongInteger" or name = "roLongInteger"
end function

function Whole(value as Dynamic, low as Integer, high as Integer) as Boolean
    if not IsNumber(value) then return false
    return value >= low and value <= high and value = Int(value)
end function

function ValidFeedUrl(url as Dynamic) as Boolean
    if not IsText(url) then return false
    pattern = CreateObject("roRegex", "^https://[a-z0-9-]+\.(firebaseio\.com|([a-z0-9-]+\.)?firebasedatabase\.app)/rokuDisplays/[a-f0-9]{32}\.json$", "")
    return pattern.IsMatch(url)
end function

function ValidRedirectUrl(url as Dynamic, original as String) as Boolean
    if not IsText(url) then return false
    pattern = CreateObject("roRegex", "^https://[a-z0-9-]+\.(firebaseio\.com|([a-z0-9-]+\.)?firebasedatabase\.app)/rokuDisplays/[a-f0-9]{32}\.json(\?ns=[a-z0-9-]+)?$", "")
    if not pattern.IsMatch(url) then return false
    return Instr(1, url, "/rokuDisplays/" + Right(original, 37)) > 0
end function

function TextList(value as Dynamic, limit as Integer) as Boolean
    if not IsList(value) then return false
    if value.Count() > limit then return false
    for each item in value
        if not IsText(item) then return false
        if Len(item) > 160 then return false
    end for
    return true
end function

function ValidDisplay(data as Dynamic) as Boolean
    if not IsMap(data) then return false
    if data.schemaVersion <> 1 then return false
    if type(data.enabled) <> "Boolean" and type(data.enabled) <> "roBoolean" then return false
    if not IsText(data.date) then return false
    if Len(data.date) > 32 then return false
    if not TextList(data.checkedInNames, 300) then return false
    if not IsList(data.teams) or not IsList(data.games) then return false
    if data.teams.Count() > 32 or data.games.Count() > 1000 then return false
    if not Whole(data.currentGame, 0, data.games.Count()) then return false
    if not Whole(data.scoreTarget, 1, 999) then return false
    for each team in data.teams
        if not IsMap(team) then return false
        if not IsText(team.name) then return false
        if Len(team.name) > 160 then return false
        if not TextList(team.players, 100) then return false
        if not Whole(team.subs, 0, 100) then return false
    end for
    for each game in data.games
        if not IsMap(game) then return false
        if not Whole(game.a, 0, data.teams.Count() - 1) then return false
        if not Whole(game.b, 0, data.teams.Count() - 1) then return false
        if game.a = game.b then return false
        if not Whole(game.scoreA, 0, 999) or not Whole(game.scoreB, 0, 999) then return false
        if not Whole(game.target, 1, 999) then return false
        if type(game.finished) <> "Boolean" and type(game.finished) <> "roBoolean" then return false
        if type(game.sidesSwapped) <> "Boolean" and type(game.sidesSwapped) <> "roBoolean" then return false
    end for
    return true
end function

function DecodeFrame(envelope as Dynamic) as Dynamic
    if not IsMap(envelope) then return invalid
    if envelope.schemaVersion <> 1 then return invalid
    if not IsText(envelope.json) then return invalid
    if Len(envelope.json) > 131072 then return invalid
    if not IsNumber(envelope.sentAt) then return invalid
    result = ParseJson(envelope.json)
    if not ValidDisplay(result) then return invalid
    return result
end function

function ApplyFeedEvent(current as Dynamic, kind as String, packet as Dynamic) as Dynamic
    if not IsMap(packet) then return invalid
    if not IsText(packet.path) then return invalid
    if kind <> "put" and kind <> "patch" then return invalid
    path = packet.path
    if path = "/" or path = ""
        if kind = "put" then return packet.data
        if not IsMap(packet.data) then return invalid
        if not IsMap(current) then current = {}
        result = {}
        result.Append(current)
        result.Append(packet.data)
        return result
    end if
    if not IsMap(current) then return invalid
    key = Mid(path, 2)
    if key <> "json" and key <> "sentAt" and key <> "schemaVersion" then return invalid
    result = {}
    result.Append(current)
    result[key] = packet.data
    return result
end function

function PointState(game as Dynamic, side as String) as String
    ours = game.scoreA
    theirs = game.scoreB
    if side = "b"
        ours = game.scoreB
        theirs = game.scoreA
    end if
    if ours >= game.target and ours - theirs >= 2 then return "Winner"
    if theirs >= game.target and theirs - ours >= 2 then return ""
    if ours + 1 >= game.target and ours + 1 - theirs >= 2 then return "Set Point"
    return ""
end function
