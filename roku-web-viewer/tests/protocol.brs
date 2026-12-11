sub Main()
    key = "0123456789abcdef0123456789abcdef"
    url = "https://renderer.example/display/"+key+"/frame.jpg"
    Assert(ValidImageUrl(url),"Valid HTTPS image endpoint")
    Assert(not ValidImageUrl("https://volleyball-night.web.app/?mode=tv"),"Reject raw HTML URL")
    Assert(not ValidImageUrl("http://renderer.example/display/"+key+"/frame.jpg"),"HTTP disabled by default")
    Assert(ValidImageUrl("http://127.0.0.1:8080/display/"+key+"/frame.jpg",true),"Explicit local HTTP test")
    Assert(not ValidImageUrl(url+"?token=secret"),"No extra query string")
    Assert(not ValidImageUrl("https://user:pass@renderer.example/display/"+key+"/frame.jpg"),"No embedded credentials")
    headers={"Content-Type":"image/jpeg","Content-Length":"12345","X-Frame-Age-Ms":"200","X-Frame-Sequence":"1","X-Capture-Width":"1280","X-Capture-Height":"720"}
    Assert(ValidFrameHeaders(headers),"Fresh JPEG frame")
    headers["X-Frame-Age-Ms"]="20000"
    Assert(not ValidFrameHeaders(headers),"Reject old image")
    headers["X-Frame-Age-Ms"]="0"
    headers["Content-Type"]="text/html"
    Assert(not ValidFrameHeaders(headers),"Reject HTML error body")
    headers["Content-Type"]="image/jpeg"
    headers["Content-Length"]="4000000"
    Assert(not ValidFrameHeaders(headers),"Bound compressed image size")
    fit=FittedImage(1920,1080)
    Assert(Abs(fit.x)<0.1 and Abs(fit.y)<0.1,"16:9 fills screen")
    fit=FittedImage(1000,1000)
    Assert(fit.x=280 and fit.y=0,"Square images keep aspect ratio")
    print "PASS: Roku image protocol validates endpoints, freshness, content types, size bounds, and aspect ratio."
end sub
sub Assert(condition as Boolean, message as String)
    if not condition
        print "FAIL: "+message
        stop
    end if
end sub
