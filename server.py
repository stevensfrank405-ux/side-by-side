from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from secrets import token_urlsafe
from threading import RLock
from time import monotonic
import json, sys

ROOT = Path(__file__).parent
COUNTRIES = frozenset(json.loads((ROOT/"countries.json").read_text()))
lock = RLock()
users, rooms, reports = {}, {}, deque(maxlen=100)
waiting = []
LIMIT = 100
from collections import deque
from secrets import token_urlsafe, choice
from pathlib import Path
from threading import RLock
from time import monotonic
import sqlite3
import os

db = sqlite3.connect(os.getenv('SIDE_BY_SIDE_DB',str(Path(__file__).with_name('private-data.sqlite3'))),check_same_thread=False)
db.executescript("""CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, alias TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS blocked (owner TEXT NOT NULL, other TEXT NOT NULL, PRIMARY KEY(owner,other));
CREATE TABLE IF NOT EXISTS friends (first TEXT NOT NULL, second TEXT NOT NULL, PRIMARY KEY(first,second));""")
EMOJIS = ('👍','❤️','😂','😮','👎')
invites = {}
def profile(token):
    row = db.execute('SELECT alias FROM profiles WHERE id=?',(token,)).fetchone()
    return row[0] if row else None
def new_profile():
    token=token_urlsafe(32)
    alias=choice(('Quiet','Silver','Little','Gentle','Bright','Hidden'))+' '+choice(('Moon','Finch','Cloud','River','Star','Leaf'))+' '+str(int.from_bytes(os.urandom(2),'big')).zfill(5)
    db.execute('INSERT INTO profiles VALUES (?,?)',(token,alias))
    db.commit()
    return token,alias
def pair(a,b): return tuple(sorted((a,b)))
def blocked(a,b):
    return db.execute('SELECT 1 FROM blocked WHERE (owner=? AND other=?) OR (owner=? AND other=?)',(a,b,b,a)).fetchone() is not None
def is_friend(a,b):
    return db.execute('SELECT 1 FROM friends WHERE first=? AND second=?',pair(a,b)).fetchone() is not None
def save_friend(a,b):
    db.execute('INSERT OR IGNORE INTO friends VALUES (?,?)',pair(a,b))
    db.commit()
def save_block(a,b):
    db.execute('INSERT OR IGNORE INTO blocked VALUES (?,?)',(a,b))
    db.execute('DELETE FROM friends WHERE first=? AND second=?',pair(a,b))
    invites.pop((a,b),None);invites.pop((b,a),None)
    db.commit()
def friend_list(a):
    return [
      {'alias':alias,'online':b in users}
      for b,alias in friend_pairs(a)
    ]
def friend_pairs(a):
    return db.execute("""
      SELECT p.id,p.alias FROM friends f JOIN profiles p
      ON p.id=CASE WHEN f.first=? THEN f.second ELSE f.first END
      WHERE f.first=? OR f.second=? ORDER BY p.alias
    """,(a,a,a)).fetchall()
def match(a,b):
    rid=token_urlsafe(16)
    for t in (a,b):
        if t in waiting: waiting.remove(t)
        end_invites(t)
        users[t].update(room=rid,status='Connected')
    rooms[rid]=dict(members=[a,b],messages=deque(maxlen=100),seq=0,started=monotonic(),reactions={},consent=set(),typing={},replies={})



def end_invites(token):
    for k in list(invites):
        if token in k: invites.pop(k)

def leave(token):
    user = users[token]
    if token in waiting: waiting.remove(token)
    room = rooms.pop(user['room'], None)
    user.update(room=None, status='Ready')
    if room:
        for other in room['members']:
            if other != token:
                users[other].update(room=None, status='Partner left')

def join(token):
    me = users[token]
    for other in waiting[:]:
        them = users[other]
        if other == token or other in me['blocked'] or token in them['blocked'] or blocked(token,other) or is_friend(token,other) or me['last_partner']==other or them['last_partner']==token:
            continue
        if me['target'] and me['target']!=them['country']: continue
        if them['target'] and them['target']!=me['country']: continue
        match(token,other)
        return
    if token not in waiting: waiting.append(token)
    me['status'] = 'Waiting for someone…'

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, *args):
        pass

    def send_data(self, status, data, mime='application/json; charset=utf-8'):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        assets = {'/':('index.html','text/html'), '/app.js':('app.js','text/javascript'), '/style.css':('style.css','text/css')}
        path = self.path.split('?',1)[0]
        if path not in assets: return self.send_data(404, {'error':'Not found'})
        name, mime = assets[path]
        self.send_data(200, (ROOT/name).read_bytes(), mime+'; charset=utf-8')

    def do_POST(self):
        if self.path != '/api' or self.headers.get('Content-Type') != 'application/json':
            return self.send_data(404, {'error':'Not found'})
        if self.headers.get('Sec-Fetch-Site') not in (None, 'same-origin'):
            return self.send_data(403, {'error':'Cross-origin requests are not allowed'})
        try:
            n = int(self.headers.get('Content-Length', '0'))
            if not 0 < n <= 8192: raise ValueError()
            req = json.loads(self.rfile.read(n))
            if not isinstance(req, dict): raise ValueError()
        except (ValueError, OSError, UnicodeError):
            return self.send_data(400, {'error':'Invalid request'})
        action = req.get('action')
        token = req.get('token')
        now = monotonic()
        with lock:
            for key, u in list(users.items()):
                if now-u['seen'] > 70:
                    leave(key)
                    del users[key]
                    end_invites(key)
            if action == 'presence':
                return self.send_data(200, {'online':len(users)})
            for k, t in list(invites.items()):
                if now-t>60: invites.pop(k)
            if action in ('session','lobby'):
                country,target=req.get('country',''),req.get('target','')
                if any(not isinstance(code,str) or (code and code not in COUNTRIES) for code in (country,target)):
                    return self.send_data(400, {'error':'Choose a valid country or Worldwide'})
                if req.get('accepted') is not True:
                    return self.send_data(403, {'error':'Confirm the age requirement and rules first'})
                alias=profile(token) if isinstance(token,str) else None
                if alias is None:
                    if len(users)>=LIMIT: return self.send_data(503, {'error':'Demo is full'})
                    token,alias=new_profile()
                if token not in users:
                    if len(users)>=LIMIT: return self.send_data(503, {'error':'Demo is full'})
                    users[token]=dict(room=None,status='Ready',seen=now,blocked=set(),last=0,last_partner=None,country=country,target=target)
            if not isinstance(token, str) or token not in users:
                return self.send_data(401, {'error':'Session ended. Reload to start again.'})
            me = users[token]
            me['seen'] = now
            rid = me['room']
            room = rooms.get(rid)
            if action=='state' and room and req.get('room')==rid and type(req.get('typing')) is bool:
                if req['typing']: room['typing'][token]=now+3
                else: room['typing'].pop(token,None)
            if action in ('session','find'):
                if not room:
                    if action=='session': me.update(country=country,target=target)
                    join(token)
            elif action == 'lobby':
                if not room:
                    leave(token)
            elif action == 'pause':
                leave(token)
                end_invites(token)
            elif action in ('invite','accept_friend_chat','dismiss_friend_chat'):
                name=req.get('friend')
                target=next((k for k,alias in friend_pairs(token) if alias==name),None)
                if not target or blocked(token,target):
                    return self.send_data(404, {'error':'Friend unavailable'})
                if action=='dismiss_friend_chat':
                    invites.pop((target,token),None)
                elif room or target not in users or users[target]['room']:
                    return self.send_data(409, {'error':'One of you is already chatting or offline'})
                elif action=='invite':
                    leave(token)
                    invites[(token,target)]=now
                    me['status']='Invite sent'
                elif (target,token) in invites:
                    end_invites(token)
                    end_invites(target)
                    match(token,target)
                else:
                    return self.send_data(409, {'error':'That invite has expired'})
            elif action == 'next':
                if room and rid == req.get('room'):
                    other = next(m for m in room['members'] if m != token)
                    me['last_partner'] = other
                    users[other]['last_partner'] = token
                    leave(token)
                    join(token)
                elif not room:
                    join(token)
            elif action == 'leave':
                leave(token)
                end_invites(token)
                del users[token]
                return self.send_data(200, {'online':len(users)})
            elif action in ('report','block','send','react','friend','dismiss_friend'):
                if not room or rid != req.get('room'):
                    return self.send_data(409, {'error':'That chat already ended'})
                other = next(m for m in room['members'] if m != token)
                if action == 'send':
                    message = req.get('text')
                    if not isinstance(message,str) or not 1 <= len(message.strip()) <= 500:
                        return self.send_data(400, {'error':'Use 1–500 characters'})
                    if now-me['last'] < 0.6:
                        return self.send_data(429, {'error':'Please slow down'})
                    quote_id=req.get('replyTo')
                    quoted=None
                    if quote_id is not None:
                        if type(quote_id) is not int:
                            return self.send_data(400, {'error':'Invalid reply target'})
                        quoted=next((txt for mid,_,txt in room['messages'] if mid==quote_id),None)
                        if quoted is None:
                            return self.send_data(409, {'error':'That message is no longer available for replies'})
                    me['last'] = now
                    room['typing'].pop(token,None)
                    room['seq'] += 1
                    if len(room['messages'])==100:
                        room['reactions'].pop(room['messages'][0][0], None)
                        room['replies'].pop(room['messages'][0][0], None)
                    room['messages'].append((room['seq'],token,message.strip()))
                    if quoted is not None:
                        room['replies'][room['seq']]={'id':quote_id,'text':quoted[:120]+('…' if len(quoted)>120 else '')}
                elif action=='react':
                    mid,emoji=req.get('id'),req.get('emoji')
                    if type(mid) is not int or emoji not in EMOJIS or not any(i==mid for i,_,_ in room['messages']):
                        return self.send_data(400, {'error':'Reaction unavailable'})
                    row=room['reactions'].setdefault(mid,{})
                    if row.get(token)==emoji: row.pop(token)
                    else: row[token]=emoji
                elif action in ('friend','dismiss_friend'):
                    two_way=len({t for _,t,_ in room['messages']})==2
                    if room['seq']<10 or not two_way:
                        return self.send_data(409, {'error':'Friend option unlocks after 10 messages from both sides combined'})
                    if action=='dismiss_friend':
                        room.setdefault('dismissed',set()).add(token)
                        room['consent'].discard(token)
                    else:
                        room['consent'].add(token)
                        if len(room['consent'])==2 and not blocked(token,other) and not is_friend(token,other):
                            save_friend(token,other)
                            room['friend_at']=room['seq']
                else:
                    if action == 'report':
                        reports.append({'room':rid,'reporter':token,'messages':list(room['messages'])[-10:]})
                    save_block(token,other)
                    leave(token)
                    me['status'] = 'Reported and blocked' if action == 'report' else 'Partner blocked'
            elif action not in ('session','state'):
                return self.send_data(400, {'error':'Unknown action'})
            rid = me['room']
            room = rooms.get(rid)
            peer = next((m for m in room['members'] if m!=token),None) if room else None
            mode = None
            if room and is_friend(token,peer): mode='saved'
            elif room and room['seq']>=10 and len({t for _,t,_ in room['messages']})==2:
                if token not in room.get('dismissed',set()):
                    mode = 'pending' if token in room['consent'] else 'offer'
            data = dict(room=rid,status=me['status'],online=len(users),elapsed=max(0,int(now-room['started'])) if room else 0,
                        peerTyping=bool(peer and room['typing'].get(peer,0)>now),friendAt=room.get('friend_at') if room else None,
                        alias=profile(token),peer=profile(peer) if peer and mode=='saved' else None,friendMode=mode,friends=friend_list(token),
                        incoming=[profile(a) for a,b in invites if b==token and a in users],
                        messages=[
                {'id':i,'mine':t==token,'text':s,'reaction':room['reactions'].get(i,{}).get(token),
                 'otherReaction':room['reactions'].get(i,{}).get(peer),'reply':room['replies'].get(i)}
                for i,t,s in room['messages']
            ] if room else [])
            if action in ('session','lobby'): data['token']=token
        self.send_data(200,data)

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv)>1 else 8000
    print(f'Open http://127.0.0.1:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()

