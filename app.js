const el=id=>document.getElementById(id);
const demo=new URLSearchParams(location.search).get('guest')||'1';
const key='side-by-side-v3-'+( /^[1-9][0-9]?$/.test(demo)?demo:'1');
let screen='landing', selected=null, friendsData=[], lastTyped=0, typedRoom=null, filterCountry=false;
let token=null, room=null, latest=0, busy=false, entered=false, friendsSignature='', toastTimer, lastStatus='', lastNotice='', noticeRoom=null;
try {token=localStorage.getItem(key);} catch {}
let soundOn=false,audio=null,resuming=null;
const soundKey='side-by-side-sounds';
try{soundOn=localStorage.getItem(soundKey)==='on';}catch{}
function soundLabel(){
 el('soundLabelText').textContent='Sounds: '+(soundOn?'on':'off');
 el('soundToggle').setAttribute('aria-pressed',String(soundOn));
}
function unlockSound(){
 if(!soundOn)return Promise.resolve(false);
 try{
   audio??=new (window.AudioContext||window.webkitAudioContext)();
   if(audio.state==='running')return Promise.resolve(true);
   if(!resuming)resuming=audio.resume().then(()=>audio.state==='running',()=>false).finally(()=>{resuming=null;});
   return resuming;
 }catch{return Promise.resolve(false);}
}
function playTone(kind='receive'){
 if(!soundOn)return;
 const requested=performance.now();
 const play=()=>{
   if(!soundOn||audio?.state!=='running'||performance.now()-requested>1200)return;
   const send=kind==='send';
   const notes=send?[[780,620,0,.11]]:[[640,670,0,.12],[920,870,.1,.17]];
   const t=audio.currentTime;
   const indicator=el('soundToggle');
   indicator.dataset.soundScheduled=kind;
   for(const [i,[start,end,offset,length]] of notes.entries()){
     const at=t+offset,gain=audio.createGain(),tone=audio.createOscillator();
     tone.type=send?'triangle':'sine';
     tone.frequency.setValueAtTime(start,at);
     tone.frequency.exponentialRampToValueAtTime(end,at+length*.8);
     gain.gain.setValueAtTime(.001,at);
     gain.gain.exponentialRampToValueAtTime(send?.24:.27,at+.012);
     gain.gain.exponentialRampToValueAtTime(.001,at+length);
     tone.connect(gain).connect(audio.destination);
     tone.onended=()=>{
       tone.disconnect();gain.disconnect();
       if(i===notes.length-1){indicator.dataset.soundCompleted=kind;}
     };
     tone.start(at);tone.stop(at+length+.012);
   }
 };
 if(audio?.state==='running')play();else unlockSound().then(play);
}
soundLabel();
el('soundToggle').onclick=()=>{
 soundOn=!soundOn;try{localStorage.setItem(soundKey,soundOn?'on':'off');}catch{}
 soundLabel();
 if(soundOn)playTone('sample');
};
window.addEventListener('storage',e=>{if(e.key===soundKey){soundOn=e.newValue==='on';soundLabel();}});
document.addEventListener('pointerdown',()=>{if(soundOn&&audio?.state!=='running')unlockSound();},{passive:true});
document.addEventListener('keydown',()=>{if(soundOn&&audio?.state!=='running')unlockSound();});
const codes=["AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ", "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FM", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HM", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK", "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW", "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "UM", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VI", "VN", "VU", "WF", "WS", "YE", "YT", "ZA", "ZM", "ZW"];
const regionNames=new Intl.DisplayNames(['en'],{type:'region'});
for(const [code,name] of codes.map(code=>[code,regionNames.of(code)]).sort((a,b)=>a[1].localeCompare(b[1]))){
 for(const id of ['targetCountry','ownCountry']){const opt=document.createElement('option');opt.value=code;opt.textContent=name;el(id).append(opt);}
}
function syncSetup(){
 el('targetLabel').hidden=!filterCountry;
 el('worldwide').setAttribute('aria-pressed',String(!filterCountry));
 el('byCountry').setAttribute('aria-pressed',String(filterCountry));
 el('start').disabled=!el('agree').checked||(filterCountry&&!el('targetCountry').value);
}
el('showRules').onclick=()=>{show('welcome');el('backLanding').focus();};
el('backLanding').onclick=()=>{show('landing');el('showRules').focus();};
el('worldwide').onclick=()=>{filterCountry=false;syncSetup();};
el('byCountry').onclick=()=>{filterCountry=true;syncSetup();el('targetCountry').focus();};
el('targetCountry').onchange=syncSetup;

const emojis=['👍','❤️','😂','😮','👎'];
const emojiNames=['Thumbs up','Heart','Laugh','Surprised','Thumbs down'];
let picked=null, replyDraft=null, ignoreBubbleClickUntil=0;
const snippet=text=>text.length>120?text.slice(0,120)+'…':text;
function clearReply(){
 replyDraft=null;
 el('replyDraft').hidden=true;
 el('replyText').textContent='';
}
function startReply(id,text){
 if(!room)return;
 closePicker();
 replyDraft={id,text};
 el('replyText').textContent=snippet(text);
 el('replyDraft').hidden=false;
 el('message').focus({preventScroll:true});
}
function touchReply(bubble,id,text){
 let touch=null;
 bubble.addEventListener('pointerdown',e=>{
   if(e.pointerType==='touch'||e.pointerType==='pen')touch={id:e.pointerId,x:e.clientX,y:e.clientY};
 });
 bubble.addEventListener('pointercancel',()=>{touch=null;});
 bubble.addEventListener('pointerup',e=>{
   if(!touch||touch.id!==e.pointerId)return;
   const x=e.clientX-touch.x,y=e.clientY-touch.y;touch=null;
   if(x>48&&x>Math.abs(y)*1.4){ignoreBubbleClickUntil=performance.now()+400;startReply(id,text);}
 });
}
function jumpToMessage(id){
 const original=el('messages').querySelector('.bubble[data-id="'+id+'"]');
 if(!original){toast('Original message is no longer in view.');return;}
 original.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 original.querySelector('.message-touch').focus({preventScroll:true});
 original.classList.remove('reply-highlight');
 requestAnimationFrame(()=>original.classList.add('reply-highlight'));
}
el('cancelReply').onclick=()=>{clearReply();el('message').focus();};

function closePicker(restore=false){
 if(picked){
   picked.anchor.setAttribute('aria-expanded','false');
   if(restore&&picked.anchor.isConnected)picked.anchor.focus({preventScroll:true});
 }
 picked=null;el('reactionPicker').hidden=true;
}
function placePicker(){
 if(!picked)return;
 const box=picked.anchor.getBoundingClientRect(), log=el('messages').getBoundingClientRect(), menu=el('reactionPicker');
 if(box.bottom<log.top||box.top>log.bottom){closePicker();return;}
 const margin=8;
 const left=picked.anchor.closest('.mine')?box.right-menu.offsetWidth:box.left;
 menu.style.left=Math.max(margin,Math.min(left,innerWidth-menu.offsetWidth-margin))+'px';
 menu.style.top=(box.top>=menu.offsetHeight+margin*2?box.top-menu.offsetHeight-margin:Math.min(innerHeight-menu.offsetHeight-margin,box.bottom+margin))+'px';
}
function openPicker(anchor,id,text){
 if(picked?.id===id){closePicker();return;}
 closePicker();
 const menu=el('reactionPicker');menu.replaceChildren();
 for(const [i,emoji] of emojis.entries()){
   const b=document.createElement('button');b.type='button';b.textContent=emoji;
   b.setAttribute('aria-label',emojiNames[i]);
   b.setAttribute('aria-pressed',String(anchor.dataset.reaction===emoji));
   b.onclick=()=>{closePicker(true);action('react',{id,emoji});};menu.append(b);
 }
 const reply=document.createElement('button');
 reply.type='button';reply.className='pick-reply';reply.textContent='Reply';
 reply.onclick=()=>startReply(id,text);menu.append(reply);
 picked={anchor,id};anchor.setAttribute('aria-expanded','true');
 menu.hidden=false;placePicker();
 if(!menu.hidden)menu.firstElementChild.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
 if(picked&&!e.target.closest('#reactionPicker')&&!picked.anchor.contains(e.target))closePicker();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&picked){e.preventDefault();closePicker(true);}});
window.addEventListener('resize',placePicker);
el('messages').addEventListener('scroll',placePicker);

const note=()=>el(entered?'note':'startNote');
const descriptions={
 'Partner left':['Your partner left','Tap Next stranger whenever you’re ready.'],
 'Reported and blocked':['Report saved and guest blocked','Select Next stranger to search again. Reports in this preview aren’t reviewed.'],
 'Partner blocked':['Guest blocked','Select Next stranger to search again.'],
 'Waiting for someone…':['','We’ll connect you automatically when someone is available.']
};
async function request(action, extra={}){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({token,room,action,...(action==='state'?{typing:Boolean(typedRoom&&typedRoom===room&&performance.now()-lastTyped<1900&&el('message').value.trim())}:{}),...extra}),signal:AbortSignal.timeout(5000)});
 const data=await res.json();
 if(!res.ok) throw Object.assign(new Error(data.error),{code:res.status});
 return data;
}
function show(view,focus=false){
 if(view!=='chat')closePicker();
 screen=view;
 document.body.classList.toggle('chat-visible',view==='chat');
 el('landing').hidden=view!=='landing';
 el('welcome').hidden=view!=='welcome';
 el('find').hidden=['welcome','landing'].includes(view)||(view==='chat'&&(Boolean(room)||lastStatus.startsWith('Waiting')));
 el('chat').hidden=view!=='chat';
 el('saved').hidden=view!=='friends';
 if(view==='friends'&&focus)el('saved').focus();
}
function mode(active){
 entered=active;show(active?'chat':'landing');
 if(!active){clearReply();el('find').disabled=false;el('chatToast').hidden=true;el('notification').hidden=true;lastNotice='';noticeRoom=null;lastStatus='';}
}
function toast(message){
 const target=el('chatToast');target.textContent=message;target.hidden=false;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>target.hidden=true,6500);
}
function banner(node,text){
 const elmt=el(node);
 if(elmt.textContent!==text)elmt.textContent=text;
 elmt.hidden=!text;
}
function render(data){
 el('count').textContent=data.online;
 el('landingOnline').textContent=data.online;
 if(!entered)return;
 const prev=room;
 if(data.token){token=data.token;try{localStorage.setItem(key,token);}catch{}}

 room=data.room||null;
 renderFriends(data);
 if(room&&!prev&&screen==='friends')show('chat');
 const log=el('messages'), empty=el('empty');
 if(prev!==room){setMenu(false);closePicker();clearReply();typedRoom=null;lastTyped=0;
   if(prev)toast(['Partner left','Partner disconnected'].includes(data.status)?'Your chat partner left.':'Your previous chat ended.');
   banner('notification','');lastNotice='';noticeRoom=null;log.querySelectorAll('.bubble,.friend-milestone').forEach(n=>n.remove());latest=0;el('message').value='';}
 const status=room?'Connected':data.status;
 if(!room && status==='Partner left' && lastStatus!==status && !prev)toast('Your chat partner left.');
 lastStatus=status;
 banner('roomBanner',room?(data.elapsed<6?'Chat started. Say hello!':''):'');
 el('status').textContent=room?'Chatting with a stranger':status.startsWith('Waiting')?'Finding a stranger…':status;
 const ended=!room&&['Partner left','Partner blocked','Reported and blocked'].includes(status);
 el('endedCard').hidden=!ended;
 const [heading,detail]=descriptions[status]||(room?['Say hello','You’re matched. Start with a simple greeting.']:['Ready when you are','Find a stranger or invite a saved friend.']);
 el('emptyIcon').hidden=!status.startsWith('Waiting');
 empty.querySelector('strong').textContent=heading;empty.querySelector('strong').hidden=!heading;
 el('emptyDetail').textContent=ended?'':detail;
 empty.hidden=Boolean(data.messages.length);
 let receivedNew=false;
 for(const m of data.messages){
   if(m.id<=latest) continue;
   const line=document.createElement('div'), message=document.createElement('button'), badges=document.createElement('span');
   line.className='bubble new-bubble'+(m.mine?' mine':'');line.dataset.id=m.id;
   message.type='button';message.className='message-touch';message.textContent=m.text;
   message.setAttribute('aria-label',(m.mine?'Your message: ':'Received message: ')+m.text+'. Open reactions and reply.');
   message.setAttribute('aria-expanded','false');message.setAttribute('aria-controls','reactionPicker');
   message.onclick=()=>{if(performance.now()>=ignoreBubbleClickUntil)openPicker(message,m.id,m.text);};
   touchReply(message,m.id,m.text);
   if(m.reply){
     const quote=document.createElement('button');quote.type='button';quote.className='quoted-message';
     quote.setAttribute('aria-label','Jump to quoted message: '+m.reply.text);
     const heading=document.createElement('strong');heading.textContent='Reply to';
     const quoted=document.createElement('span');quoted.textContent=m.reply.text;
     quote.append(heading,quoted);quote.onclick=()=>jumpToMessage(m.reply.id);
     line.classList.add('has-quote');line.append(quote);
   }
   badges.className='reaction-badges';badges.hidden=true;
   line.append(message,badges);log.append(line);latest=m.id;
   if(!m.mine&&prev===room)receivedNew=true;
   if(log.querySelectorAll('.bubble').length>100){
     const oldest=log.querySelector('.bubble');
     if(picked&&oldest.contains(picked.anchor))closePicker();
     oldest.remove();
   }
   log.scrollTop=log.scrollHeight;
 }
 for(const m of data.messages){
   const line=log.querySelector('[data-id="'+m.id+'"]');if(!line)continue;
   const anchor=line.querySelector('.message-touch');
   anchor.dataset.reaction=m.reaction||'';
   const box=line.querySelector('.reaction-badges');
   const active=emojis.map((emoji,i)=>({emoji,name:emojiNames[i],count:Number(m.reaction===emoji)+Number(m.otherReaction===emoji)})).filter(x=>x.count);
   const label=active.map(x=>x.emoji+(x.count>1?' '+x.count:'')).join('  ');
   if(box.textContent!==label)box.textContent=label;
   box.hidden=!active.length;
   if(active.length)box.setAttribute('aria-label',active.map(x=>x.name+' '+x.count).join(', '));
 }
 if(receivedNew)playTone('receive');
 const friendMessage=data.peer&&data.messages.filter(m=>!m.mine).at(-1);
 if(friendMessage&&noticeRoom!==room){noticeRoom=room;lastNotice='';}
 if(friendMessage&&lastNotice!==String(friendMessage.id)){
   lastNotice=String(friendMessage.id);
   banner('notification','New message from '+data.peer);
 }else if(!room&&data.incoming.length)banner('notification','Chat invite from '+data.incoming[0]);
 else if(!room&&data.status!=='Invite sent'&&el('notification').textContent.startsWith('Chat invite from '))banner('notification','');
 if(room&&data.friendAt!=null&&data.peer){
   let card=log.querySelector('.friend-milestone');
   const isNew=!card;
   if(isNew){
     card=document.createElement('div');card.className='friend-milestone';
     card.setAttribute('role','status');
     const icon=document.createElement('span');icon.textContent='✦';icon.setAttribute('aria-hidden','true');
     const title=document.createElement('strong');title.textContent='You’re friends now';
     const subtitle=document.createElement('small');subtitle.textContent='Saved as '+data.peer;
     card.append(icon,title,subtitle);
   }
   const nextMessage=Array.from(log.querySelectorAll('.bubble')).find(b=>Number(b.dataset.id)>data.friendAt)||null;
   if(isNew||card.nextElementSibling!==nextMessage)log.insertBefore(card,nextMessage);
   if(isNew&&(!nextMessage))log.scrollTop=log.scrollHeight;
 }
 const f=data.friendMode;
 el('friendOffer').hidden=!f||f==='saved';
 el('friendTitle').textContent=f==='saved'?'You’re now friends with '+data.peer:f==='pending'?'Waiting for them to agree':'Keep in touch?';
 el('friendDetail').textContent=f==='saved'?'Find them under Saved friends.':'You’ll only become friends if you both agree.';
 el('friend').hidden=f!=='offer';el('dismissFriend').hidden=!(f==='offer'||f==='pending');
 el('find').disabled=Boolean(room);
 el('find').hidden=Boolean(room)||status.startsWith('Waiting');
 el('timer').hidden=!room;
 el('timer').textContent=[Math.floor(data.elapsed/60),data.elapsed%60].map(n=>String(n).padStart(2,'0')).join(':');
 const nextHidden=!room&&!['Partner left','Partner blocked','Reported and blocked'].includes(status);
 el('next').hidden=nextHidden;
 el('nextMobile').hidden=nextHidden&&status!=='Ready';
 el('nextMobile').textContent=status==='Ready'?'Find':'Next';
 el('nextMobile').setAttribute('aria-label',status==='Ready'?'Find a stranger':'Next stranger');
 el('mobileChatTitle').textContent=data.peer||'Side by Side';
 el('roomOnline').textContent=data.online+' online';
 const mobileStatus=room?'Connected':status.startsWith('Waiting')?'Searching…':status==='Ready'?'':status;
 if(el('mobileStatus').textContent!==mobileStatus)el('mobileStatus').textContent=mobileStatus;
 el('avatar').disabled=false;
 el('peerTitle').textContent=room?(data.peer||'Anonymous guest'):(data.alias||'Guest profile');
 el('profileDetail').textContent=!room?'You don’t have a chat partner yet.':f==='saved'?'Saved friend':f==='pending'?'Friend request pending':f==='offer'?'You can add each other as friends.':'Add friend unlocks after 10 messages.';
 el('menuFriend').disabled=f!=='offer';
 for(const id of ['block','report','leave'])el(id).disabled=!room;
 el('message').disabled=el('send').disabled=!room;
 const label=(data.peer||'Stranger')+' is typing…';
 if(el('typingText').textContent!==label)el('typingText').textContent=label;
 el('typing').hidden=!room||!data.peerTyping;
 return status;
}
async function run(action,extra){
 if(busy)return false;
 busy=true;
 try{
   const searching=action==='next';
   if(searching)banner('roomBanner','Finding a new stranger…');
   const data=await request(action==='browse_friends'?'pause':action,extra);
   if(action==='send')playTone('send');
   if(action==='session'||action==='lobby')mode(true);
   if(action==='lobby'||action==='browse_friends')show('friends',true);
   if(action==='find'&&entered)show('chat');
   if(action==='leave'){mode(false);room=null;latest=0;el('messages').querySelectorAll('.bubble,.friend-milestone').forEach(n=>n.remove());}
   if(action==='next'&&room)toast('Your previous chat ended.');
   if(action==='invite'){note().textContent='Chat invitation sent.';banner('notification','Chat invite sent to '+extra.friend);}else if(action!=='presence'&&action!=='state')note().textContent='';
   render(data);
   return true;
 }catch(e){
   if(e.code===401){mode(false);token=room=null;latest=0;el('messages').querySelectorAll('.bubble,.friend-milestone').forEach(n=>n.remove());}
   if(action==='next')banner('roomBanner','');
   if(screen==='friends')banner('notification',e.message);else note().textContent=e.message;
   return false;
 }finally{busy=false;}
}
let pendingAction=false;
function action(name,extra){
 if(pendingAction)return;
 const expectedRoom=room;
 pendingAction=true;
 const go=async()=>{
   if(busy){setTimeout(go,60);return;}
   try{
     if((name==='session'||name==='lobby')&&entered)return;
     if(['next','block','report','react','friend','dismiss_friend'].includes(name)&&expectedRoom!==room)return;
     await run(name,extra);
   }finally{pendingAction=false;}
 };
 go();
}
el('agree').onchange=syncSetup;
el('start').onclick=()=>{
 if(el('start').disabled||entered)return;
 unlockSound();
 action('session',{accepted:true,country:el('ownCountry').value,target:filterCountry?el('targetCountry').value:''});
};
el('find').onclick=()=>{
 if(!entered){el('agree').focus();if(el('agree').checked)action('session',{accepted:true});else note().textContent='Confirm the rules to start matching.';}
 else action('find');
};
el('friend').onclick=()=>action('friend');
el('dismissFriend').onclick=()=>action('dismiss_friend');
function renderSelection(){
 const f=friendsData.find(x=>x.alias===selected);
 el('friendName').textContent=f?f.alias:'No friend selected';
 el('friendStatus').textContent=f?(f.online?(room?'Online. Finish the current chat before inviting.':'Online and can receive an invite.'):'Offline. You can invite them when they’re online.'):'Pick a friend from the list.';
 el('inviteSelected').hidden=!f;
 el('inviteSelected').disabled=!f||!f.online||Boolean(room);
 for(const b of el('friendList').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.friend===selected));
}
el('inviteSelected').onclick=()=>{if(selected)action('invite',{friend:selected});};
function renderFriends(data){
 const signature=JSON.stringify([data.friends,data.incoming,Boolean(data.room)]);
 if(signature===friendsSignature)return;
 friendsSignature=signature;friendsData=data.friends;
 const list=el('friendList'), incoming=el('incoming');list.replaceChildren();incoming.replaceChildren();
 if(!friendsData.length)list.textContent='No saved friends yet.';
 for(const f of friendsData){
   const button=document.createElement('button'), name=document.createElement('strong'), state=document.createElement('small');
   button.type='button';button.className='friend-select';button.dataset.friend=f.alias;name.textContent=f.alias;state.textContent=f.online?'Online':'Offline';
   button.append(name,state);button.onclick=()=>{selected=f.alias;renderSelection();};list.append(button);
 }
 for(const name of data.incoming){
   const line=document.createElement('div');line.className='friendline';
   const label=document.createElement('div');label.textContent=name+' wants to chat';line.append(label);
   for(const [caption,handler] of [['Accept','accept_friend_chat'],['Decline','dismiss_friend_chat']]){
     const b=document.createElement('button');b.className='quiet';b.textContent=caption;b.disabled=caption==='Accept'&&Boolean(data.room);
     b.onclick=()=>action(handler,{friend:name});line.append(b);
   }incoming.append(line);
 }
 renderSelection();
}
el('next').onclick=el('endNew').onclick=()=>action('next');
 el('endHome').onclick=()=>action('leave');
el('nextMobile').onclick=()=>action(lastStatus==='Ready'?'find':'next');
function setMenu(open) {
 el('profileMenu').hidden=!open;
 el('avatar').setAttribute('aria-expanded',String(open));
}
el('avatar').onclick=()=>setMenu(el('profileMenu').hidden);
el('profileMenu').addEventListener('keydown',e=>{if(e.key==='Escape'){setMenu(false);el('avatar').focus();}});
el('avatar').addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false);});
document.addEventListener('click',e=>{if(!e.target.closest('.avatar-wrap'))setMenu(false);});
el('menuFriend').onclick=()=>{setMenu(false);action('friend');};
el('leave').onclick=()=>{setMenu(false);action('next');};
el('goFriends').onclick=el('mobileFriends').onclick=()=>{
 setMenu(false);
 if(!room)action('browse_friends');
 else show('friends',true);
};
el('backChat').onclick=()=>show('chat');
el('block').onclick=()=>{setMenu(false);if(confirm('Block this guest and end the chat?'))action('block');};
el('report').onclick=()=>{setMenu(false);if(confirm('Report and block this guest? Up to ten recent messages will be included.'))action('report');};
el('message').addEventListener('input',()=>{
 typedRoom=el('message').value.trim()?room:null;
 lastTyped=performance.now();
});
el('composer').onsubmit=e=>{
 unlockSound();
 typedRoom=null;lastTyped=0;
 e.preventDefault();const input=el('message'), original=input.value, originalRoom=room, oldReply=replyDraft;
 if(!original.trim())return;
 const send=async()=>{
  if(busy){setTimeout(send,60);return;}
  if(!room||room!==originalRoom)return;
  if(await run('send',{text:original,replyTo:oldReply?.id??null})){if(input.value===original)input.value='';if(replyDraft===oldReply)clearReply();if(room)input.focus();}
 };send();
};
async function poll(){await run(entered?'state':'presence');setTimeout(poll,entered?600:2500);}
window.addEventListener('pagehide',e=>{
 if(e.persisted||!entered||!token)return;
 const body=new Blob([JSON.stringify({action:'leave',token,room})],{type:'application/json'});
 navigator.sendBeacon('/api',body);
});
window.addEventListener('pageshow',e=>{if(e.persisted&&entered)run('state');});
function fitChatViewport(){
 const viewport=window.visualViewport;
 const height=viewport&&Math.abs(viewport.scale-1)<0.02?Math.min(window.innerHeight,viewport.height):window.innerHeight;
 document.documentElement.style.setProperty('--chat-viewport',Math.round(height)+'px');
}
fitChatViewport();
window.addEventListener('resize',fitChatViewport,{passive:true});
window.visualViewport?.addEventListener('resize',fitChatViewport,{passive:true});
poll();
