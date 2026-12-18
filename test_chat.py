import json
import threading
import unittest
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import os
from itertools import count
os.environ['SIDE_BY_SIDE_DB']=':memory:'
import server

class ChatTest(unittest.TestCase):
    def test_guest_flow(self):
        http = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        threading.Thread(target=http.serve_forever, daemon=True).start()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        base = 'http://127.0.0.1:' + str(http.server_port)
        def post(action, token=None, room=None, **extra):
            req = Request(base+'/api', json.dumps(dict(action=action, token=token, room=room, **extra)).encode(), {'Content-Type':'application/json'})
            with urlopen(req, timeout=3) as res:
                return json.load(res)
        for path in ('/', '/?guest=2', '/app.js', '/style.css'):
            with urlopen(base+path, timeout=3) as res:
                self.assertEqual(res.status,200)
                self.assertIn("frame-ancestors 'none'",res.headers['Content-Security-Policy'])
        self.assertEqual(post('presence')['online'],0)
        with self.assertRaises(HTTPError) as denied:
            post('session')
        self.assertEqual(denied.exception.code,403)
        a=post('session',accepted=True)['token']
        self.assertIsNone(post('state',a)['room'])
        b=post('session',accepted=True)['token']
        rid=post('state',b)['room']
        self.assertIsNotNone(rid)
        server.rooms[rid]['started'] -= 120
        self.assertGreaterEqual(post('state',a)['elapsed'],120)
        self.assertEqual(post('state',a)['room'],rid)
        self.assertEqual(post('state',a)['room'],rid)
        self.assertEqual(post('presence')['online'],2)
        c=post('session',accepted=True)['token']
        post('send',a,rid,text='hello')
        self.assertEqual(post('state',b)['messages'][0]['text'],'hello')
        self.assertEqual(post('state',c)['messages'],[])
        with self.assertRaises(HTTPError) as wrong_room:
            post('send',c,rid,text='not a participant')
        self.assertEqual(wrong_room.exception.code,409)
        nxt=post('next',a,rid)
        self.assertNotEqual(nxt['room'],rid)
        self.assertEqual(post('state',c)['room'],nxt['room'])
        self.assertEqual(post('state',b)['status'],'Partner left')
        d=post('session',accepted=True)['token']
        self.assertIsNone(post('state',d)['room'])
        peer_room=nxt['room']
        post('state',a,peer_room,typing=True)
        self.assertTrue(post('state',c,peer_room)['peerTyping'])
        self.assertEqual(post('state',c,peer_room)['messages'],[])
        self.assertFalse(post('state',d)['peerTyping'])
        post('state',a,peer_room,typing=False)
        self.assertFalse(post('state',c,peer_room)['peerTyping'])
        post('state',a,peer_room,typing=True)
        server.rooms[peer_room]['typing'][a]=server.monotonic()-1
        self.assertFalse(post('state',c,peer_room)['peerTyping'])
        post('state',a,peer_room,typing=True)
        server.users[a]['last']=0
        post('send',a,peer_room,text='now sent')
        self.assertFalse(post('state',c,peer_room)['peerTyping'])
        self.assertEqual(post('pause',d)['status'],'Ready')
        self.assertNotIn(d,server.waiting)
        self.assertIsNone(post('state',b)['room'])
        self.assertEqual(nxt['messages'],[])
        post('send',c,nxt['room'],text='fresh room')
        post('report',a,nxt['room'])
        self.assertEqual(post('state',a)['status'],'Reported and blocked')
        self.assertEqual(len(server.reports[-1]['messages']),2)
        self.assertNotEqual(post('state',b)['room'],nxt['room'])
        self.assertEqual(post('leave',a)['online'],3)
        self.assertEqual(post('presence')['online'],3)

    def test_country_filter(self):
        server.users.clear();server.waiting.clear();server.rooms.clear();server.invites.clear()
        http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        threading.Thread(target=http.serve_forever,daemon=True).start()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        url='http://127.0.0.1:'+str(http.server_port)+'/api'
        def post(action,token=None,**extra):
            req=Request(url,json.dumps(dict(action=action,token=token,**extra)).encode(),{'Content-Type':'application/json'})
            with urlopen(req,timeout=3) as response: return json.load(response)
        a=post('session',accepted=True,country='PK',target='BD')['token']
        b=post('session',accepted=True,country='US',target='BD')['token']
        self.assertIsNone(post('state',a)['room'])
        c=post('session',accepted=True,country='BD',target='PK')['token']
        self.assertIsNotNone(post('state',a)['room'])
        self.assertEqual(post('state',a)['room'],post('state',c)['room'])
        self.assertIsNone(post('state',b)['room'])
        self.assertNotIn('country',post('state',a))
        self.assertNotIn('target',post('state',c))

    def test_friend_reaction_and_saved_block(self):
        server.users.clear();server.waiting.clear();server.rooms.clear();server.invites.clear()
        ticks=count(100)
        original=server.monotonic
        server.monotonic=lambda: next(ticks)
        self.addCleanup(setattr,server,'monotonic',original)
        http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        threading.Thread(target=http.serve_forever,daemon=True).start()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        url='http://127.0.0.1:'+str(http.server_port)+'/api'
        def post(action,token=None,room=None,**extra):
            req=Request(url,json.dumps(dict(action=action,token=token,room=room,**extra)).encode(),{'Content-Type':'application/json'})
            with urlopen(req,timeout=3) as response: return json.load(response)
        aa=post('session',accepted=True)
        bb=post('session',accepted=True)
        a,b,rid=aa['token'],bb['token'],bb['room']
        with self.assertRaises(HTTPError):
            post('friend',a,rid)
        for i in range(10): post('send',a if i%2==0 else b,rid,text=str(i))
        self.assertEqual(post('react',a,rid,id=2,emoji='😂')['messages'][1]['reaction'],'😂')
        self.assertEqual(post('state',b)['messages'][1]['otherReaction'],'😂')
        self.assertEqual(post('state',a)['friendMode'],'offer')
        self.assertEqual(post('friend',a,rid)['friendMode'],'pending')
        self.assertIsNone(post('state',a)['friendAt'])
        self.assertEqual(post('state',b)['friends'],[])
        self.assertEqual(post('friend',b,rid)['friendMode'],'saved')
        self.assertEqual(post('state',a)['friendAt'],10)
        self.assertEqual(post('state',b)['friendAt'],10)
        self.assertEqual(post('state',a)['friends'][0]['alias'],bb['alias'])
        post('leave',a);post('leave',b)
        a2=post('lobby',a,accepted=True)
        b2=post('lobby',b,accepted=True)
        self.assertEqual(a2['alias'],aa['alias'])
        self.assertEqual(b2['alias'],bb['alias'])
        post('invite',a,friend=bb['alias'])
        self.assertIn(aa['alias'],post('state',b)['incoming'])
        joined=post('accept_friend_chat',b,friend=aa['alias'])
        self.assertTrue(joined['room'])
        self.assertEqual(joined['messages'],[])
        self.assertIsNone(joined['friendAt'])
        post('send',b,joined['room'],text='Hello, friend')
        incoming=post('state',a)
        self.assertEqual(incoming['peer'],bb['alias'])
        self.assertEqual(incoming['messages'][-1]['text'],'Hello, friend')
        self.assertFalse(incoming['messages'][-1]['mine'])
        post('send',a,joined['room'],text='Reply to your greeting',replyTo=1)
        for who in (a,b):
            self.assertEqual(post('state',who)['messages'][-1]['reply'],{'id':1,'text':'Hello, friend'})
        with self.assertRaises(HTTPError) as bad_reply:
            post('send',b,joined['room'],text='Bad target',replyTo=88)
        self.assertEqual(bad_reply.exception.code,409)
        post('block',b,joined['room'])
        self.assertEqual(post('state',a)['friends'],[])
        post('leave',a);post('leave',b)
        self.assertIsNone(post('session',a,accepted=True)['room'])
        self.assertIsNone(post('session',b,accepted=True)['room'])
        with self.assertRaises(HTTPError):
            post('invite',a,friend=bb['alias'])

if __name__ == '__main__':
    unittest.main()
