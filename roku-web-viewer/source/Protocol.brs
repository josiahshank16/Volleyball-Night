function ValidImageUrl(url as Dynamic, allowHttp = false as Boolean) as Boolean
    if type(url) <> "String" and type(url) <> "roString" then return false
    scheme = "https"
    if allowHttp then scheme = "https?"
    regex = CreateObject("roRegex", "^" + scheme + "://[A-Za-z0-9.-]+(:[0-9]{1,5})?/display/[A-Za-z0-9_-]{32,128}/frame\.jpg$", "")
    return regex.IsMatch(url)
end function

function Header(headers as Object, name as String) as String
    for each key in headers
        if LCase(key) = LCase(name) then return headers[key]
    end for
    return ""
end function

function ValidFrameHeaders(headers as Object) as Boolean
    contentType = LCase(Header(headers,"content-type"))
    if Left(contentType,10) <> "image/jpeg" then return false
    age = Header(headers,"x-frame-age-ms")
    sequence = Header(headers,"x-frame-sequence")
    digits = CreateObject("roRegex","^[0-9]+$","")
    if not digits.IsMatch(age) or not digits.IsMatch(sequence) then return false
    width = Val(Header(headers,"x-capture-width"))
    height = Val(Header(headers,"x-capture-height"))
    if width < 1 or width > 1920 or height < 1 or height > 1080 then return false
    if Val(age) < 0 or Val(age) > 10000 then return false
    length = Val(Header(headers,"content-length"))
    return length > 0 and length <= 3000000
end function

function FittedImage(imageWidth as Integer, imageHeight as Integer) as Object
    scale = 1280.0 / imageWidth
    if imageHeight * scale > 720 then scale = 720.0 / imageHeight
    return {scale:scale,x:(1280-imageWidth*scale)/2,y:(720-imageHeight*scale)/2}
end function
