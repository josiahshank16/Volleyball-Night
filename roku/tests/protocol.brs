sub Main()
    Assert(ValidFeedUrl("https://test-default-rtdb.firebaseio.com/rokuDisplays/0123456789abcdef0123456789abcdef.json"), "Firebase URL")
    Assert(ValidFeedUrl("https://test-default-rtdb.europe-west1.firebasedatabase.app/rokuDisplays/0123456789abcdef0123456789abcdef.json"), "Regional Firebase URL")
    Assert(not ValidFeedUrl("http://test.firebaseio.com/rokuDisplays/0123456789abcdef0123456789abcdef.json"), "Reject HTTP")
    Assert(not ValidFeedUrl("https://example.com/rokuDisplays/0123456789abcdef0123456789abcdef.json"), "Reject other origins")
    Assert(not ValidFeedUrl("https://test.firebaseio.com/rokuDisplays/0123456789abcdef0123456789abcdef.json?auth=secret"), "No credentials in TV feed URL")
    original="https://test.firebaseio.com/rokuDisplays/0123456789abcdef0123456789abcdef.json"
    Assert(ValidRedirectUrl("https://test-s-1.firebaseio.com/rokuDisplays/0123456789abcdef0123456789abcdef.json?ns=test",original),"Firebase namespace redirect")
    Assert(not ValidRedirectUrl("https://evil.example/rokuDisplays/0123456789abcdef0123456789abcdef.json",original),"Reject untrusted redirect")
    Assert(not ValidRedirectUrl("https://test.firebaseio.com/rokuDisplays/ffffffffffffffffffffffffffffffff.json",original),"Redirect cannot change channel")
    game = {scoreA:24,scoreB:23,target:25}
    Assert(PointState(game,"a")="Set Point", "Set point")
    game.scoreB=24
    Assert(PointState(game,"a")="", "Deuce clears set point")
    game.scoreA=25
    Assert(PointState(game,"a")="Set Point", "Advantage")
    game.scoreA=26
    Assert(PointState(game,"a")="Winner", "Win by two")
    Assert(PointState(game,"b")="", "Losing side has no indicator")
    data={schemaVersion:1,enabled:true,date:"2026-12-10",checkedInNames:[],teams:[{name:"Team 1",players:[],subs:6},{name:"Team 2",players:[],subs:6}],games:[],currentGame:0,scoreTarget:25}
    envelope={schemaVersion:1,json:FormatJson(data),sentAt:12345678}
    Assert(DecodeFrame(envelope)<>invalid,"Empty check-in display")
    Assert(DecodeFrame({schemaVersion:1,json:"broken",sentAt:1})=invalid,"Reject malformed JSON")
    data.games.Push({a:0,b:5,scoreA:0,scoreB:0,target:25,finished:false,sidesSwapped:false})
    Assert(not ValidDisplay(data),"Reject invalid team references")
    data.games[0].b=1
    Assert(ValidDisplay(data),"Valid match")
    data.currentGame=1
    Assert(ValidDisplay(data),"Schedule complete")
    data.currentGame=2
    Assert(not ValidDisplay(data),"Invalid current game")
    packet={path:"/",data:envelope}
    updated=ApplyFeedEvent(invalid,"put",packet)
    Assert(updated.json=envelope.json,"Initial SSE snapshot")
    patched=ApplyFeedEvent(updated,"patch",{path:"/",data:{sentAt:222}})
    Assert(patched.sentAt=222 and patched.json=envelope.json,"Heartbeat patch preserves data")
    changed=ApplyFeedEvent(updated,"put",{path:"/json",data:"new"})
    Assert(changed.json="new","Child event")
    Assert(ApplyFeedEvent(updated,"put",{path:"/",data:invalid})=invalid,"Deleted feed")
    Assert(ApplyFeedEvent(updated,"cancel",packet)=invalid,"Reject non-data events")
    print "PASS: Roku feed validation, SSE snapshot/patch/delete, match state, deuce, set point and winner."
end sub

sub Assert(condition as Boolean, message as String)
    if not condition
        print "FAIL: " + message
        stop
    end if
end sub
