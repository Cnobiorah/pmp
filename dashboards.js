const STAGES=['Brief','Concept','Development','Delivery'];
const $=(s,e=document)=>e.querySelector(s), $$=(s,e=document)=>[...e.querySelectorAll(s)];
const opts=(list,sel)=>list.map(([v,t])=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(t)}</option>`).join('');
const pick=(label,name,list,sel)=>`<label>${label}<select name="${name}">${opts(list,sel)}</select></label>`;
const same=a=>a.map(x=>[x,x]);
const run=async fn=>{try{say('Working…');await fn();say()}catch(x){say(x.message)}};
const code=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();

async function platform(box){
  const r=await sb.rpc('platform_overview'); if(r.error||!r.data.length)return;
  box.innerHTML=`<h2>Platform owner</h2>`+r.data.map(c=>`<div class="row"><b>${esc(c.name)}</b><span>${esc(c.plan_id)}, ${esc(c.status)}, until ${new Date(c.paid_until).toLocaleDateString()}. ${c.staff} staff, ${c.projects} projects</span>
    <form data-c="${c.company_id}">${pick('Plan','plan',same(['starter','growth','business']),c.plan_id)}<button>Record 30 days paid</button></form></div>`).join('');
  $$('form',box).forEach(f=>form(f,async e=>{if(!confirm('Record a payment for this company?'))return say();ok(await sb.rpc('platform_set',{c:f.dataset.c,p:e.plan.value,d:30}));say('Recorded.');await platform(box)}));
}

let view='projects';
const day=d=>d?new Date(d+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'Not set';
async function dashboard(m,box){
  const c=m.companies.id, admin=m.role==='admin', client=m.role==='client';
  const me=ok(await sb.from('memberships').select('can_approve').eq('company_id',c).eq('user_id',user.id).single());
  const manager=admin||(!client&&me.can_approve), today=new Date().toISOString().slice(0,10);
  const projects=ok(await sb.from('projects').select('*').eq('company_id',c).order('created_at',{ascending:false}));
  const waiting=manager?ok(await sb.from('updates').select('*').eq('company_id',c).eq('status','pending').order('created_at')):[];
  const late=client?[]:ok(await sb.from('milestones').select('project_id').eq('company_id',c).neq('status','done').lt('due_date',today));
  const isLate=p=>p.status!=='completed'&&((p.expected_end&&p.expected_end<today)||late.some(x=>x.project_id===p.id));
  const state=p=>p.status==='completed'?['done','Done']:isLate(p)?['late','Overdue']:waiting.some(w=>w.project_id===p.id)?['wait','Waiting approval']:['on','Active'];
  const tabs=['projects',...(manager?['approvals']:[]),'documents',...(admin?['team']:[]),'settings'];
  if(!tabs.includes(view))view='projects';
  const role=admin?'Company admin':manager?'Project manager':client?'Client':'Staff';
  box.innerHTML=`<div class="shell"><nav class="side" aria-label="Dashboard"><small>${role}</small>${tabs.map(t=>`<button data-tab="${t}" ${t===view?'aria-current="page"':''}>${t[0].toUpperCase()+t.slice(1)}${t==='approvals'&&waiting.length?` (${waiting.length})`:''}</button>`).join('')}</nav><div class="panel"></div></div>`;
  const panel=$('.panel',box), again=()=>dashboard(m,box);
  $$('[data-tab]',box).forEach(b=>b.onclick=()=>run(async()=>{view=b.dataset.tab;await again()}));
  if(view==='settings'){panel.append(window.settingsPanel);window.settingsPanel.hidden=false;return}
  if(view==='team')return team(c,projects,panel);
  if(view==='documents'){
    const docs=ok(await sb.from('documents').select('*').eq('company_id',c).order('created_at',{ascending:false})), urls={};
    if(docs.length)ok(await sb.storage.from('progress').createSignedUrls(docs.map(d=>d.path),3600)).forEach(x=>urls[x.path]=x.signedUrl);
    panel.innerHTML=`<h2>Documents</h2>${docs.map(d=>`<div class="row"><a href="${esc(urls[d.path])}" target="_blank" rel="noopener">${esc(d.title)}</a><span>${esc(projects.find(p=>p.id===d.project_id)?.name)}</span></div>`).join('')||'<p>No documents yet. Upload one from inside a project.</p>'}`;return;
  }
  if(view==='approvals'){
    const paths=waiting.flatMap(u=>u.media.map(x=>x.path)), urls={};
    if(paths.length)ok(await sb.storage.from('progress').createSignedUrls(paths,3600)).forEach(x=>urls[x.path]=x.signedUrl);
    panel.innerHTML=`<h2>Waiting for approval</h2>${waiting.map(u=>`<div class="row"><b>${esc(projects.find(p=>p.id===u.project_id)?.name)}</b><span>${esc(u.author_name)}: ${esc(u.note)}</span>${u.media.map(x=>`<img alt="Site photo" src="${esc(urls[x.path])}">`).join('')}<p><button data-id="${u.id}" data-v="published">Approve</button> <button class="link" data-id="${u.id}" data-v="rejected">Reject</button></p></div>`).join('')||'<p>Nothing is waiting.</p>'}`;
    $$('[data-id]',panel).forEach(b=>b.onclick=()=>run(async()=>{ok(await sb.from('updates').update({status:b.dataset.v}).eq('id',b.dataset.id));await again()}));return;
  }
  const card=(n,t,k)=>`<div class="stat ${k}"><b>${n}</b>${t}</div>`;
  panel.innerHTML=`<div class="head"><h2>Projects</h2>${manager?'<button id="add" aria-expanded="false">New project</button>':''}</div>${manager?`<form id="np" class="new" hidden>${field('Project name','name','text','required')}${field('Location','loc')}${admin?field('Due date','due','date'):''}<button>Create project</button></form>`:''}<div class="stats">${card(projects.filter(p=>p.status!=='completed').length,'Active','')}${manager?card(waiting.length,'To approve','wait'):''}${card(projects.filter(isLate).length,'Overdue','late')}${card(projects.filter(p=>p.status==='completed').length,'Done','done')}</div>
    ${projects.length?`<div class="scroll"><table><thead><tr><th>Project</th><th>Status</th><th>Stage</th><th>Progress</th><th>Due</th></tr></thead><tbody>${projects.map(p=>{const[k,t]=state(p);return `<tr><td><button class="link" data-p="${p.id}">${esc(p.name)}</button></td><td><span class="tag ${k}">${t}</span></td><td>${esc(p.stage)}</td><td><progress max="100" value="${p.progress}"></progress> ${p.progress}%</td><td>${day(p.expected_end)}</td></tr>`}).join('')}</tbody></table></div>`:'<p>No projects yet.</p>'}
    <div id="due"></div><div id="detail"></div>`;
  const open=id=>run(async()=>{
    const p=projects.find(x=>x.id===id), refresh=async()=>{await again();await open(id)};
    await project(m,p,manager,$('#detail',box),refresh);
    if(!admin)return;
    $('#due',box).innerHTML=`<form class="new">${field('Due date for '+esc(p.name),'due','date',`value="${p.expected_end||''}"`)}${pick('Status','status',[['active','Active'],['completed','Completed']],p.status)}<button>Save</button></form>`;
    form($('#due form',box),async e=>{ok(await sb.from('projects').update({expected_end:e.due.value||null,status:e.status.value}).eq('id',id));await refresh()});
  });
  $$('[data-p]',panel).forEach(b=>b.onclick=()=>open(b.dataset.p));
  if(manager)$('#add',box).onclick=e=>{const f=$('#np',box);f.hidden=!f.hidden;e.target.setAttribute('aria-expanded',!f.hidden);if(!f.hidden)f.elements.name.focus()};
  if(manager)form($('#np',box),async e=>{
    const id=ok(await sb.rpc('create_project',{c,p_name:e.name.value.trim(),p_location:e.loc.value.trim()}));
    if(e.due?.value)ok(await sb.from('projects').update({expected_end:e.due.value}).eq('id',id));
    say('Project created.');await again()});
}

async function team(c,projects,box){
  const people=ok(await sb.from('memberships').select('user_id,role,can_approve,profiles(full_name)').eq('company_id',c));
  const invites=ok(await sb.from('invites').select('code,role,full_name').eq('company_id',c).is('used_at',null));
  box.innerHTML=`<h2>Team and clients</h2>${people.map(p=>`<div class="row" data-u="${p.user_id}"><b>${esc(p.profiles?.full_name)}</b><span>${p.role}</span>
      ${p.role==='staff'?`<label class="inline"><input type="checkbox" ${p.can_approve?'checked':''}> Project manager</label>`:''}${p.role==='admin'?'':'<button class="link">Remove</button>'}</div>`).join('')}
    <form>${field('Name','name','text','required')}${pick('Role','role',[['staff','Staff'],['client','Client']])}${pick('Project','project',[['','None yet'],...projects.map(p=>[p.id,p.name])])}<button>Create invite code</button></form>
    ${invites.map(i=>`<p>${esc(i.full_name)} (${i.role}): <b>${i.code}</b></p>`).join('')}`;
  const again=()=>team(c,projects,box);
  $$('[data-u]',box).forEach(row=>{
    const q=t=>t.eq('company_id',c).eq('user_id',row.dataset.u);
    const tick=$('input',row), del=$('button',row);
    if(tick)tick.onchange=()=>run(async()=>ok(await q(sb.from('memberships').update({can_approve:tick.checked}))));
    if(del)del.onclick=()=>confirm('Remove this person?')&&run(async()=>{ok(await q(sb.from('memberships').delete()));await again()});
  });
  form($('form',box),async e=>{ok(await sb.from('invites').insert({code:code(),company_id:c,role:e.role.value,full_name:e.name.value.trim(),project_id:e.project.value||null}));say('Invite created. Send them the code.');await again()});
}

async function project(m,p,manager,box,again){
  const c=m.companies.id, client=m.role==='client', team=!client;
  const get=async t=>ok(await sb.from(t).select('*').eq('project_id',p.id).order('created_at'));
  const [ups,msgs,docs]=await Promise.all(['updates','messages','documents'].map(get));
  const miles=ok(await sb.from('milestones').select('*').eq('project_id',p.id).order('due_date'));
  const paths=[...ups.flatMap(u=>u.media.map(x=>x.path)),...docs.map(d=>d.path)], urls={};
  if(paths.length)ok(await sb.storage.from('progress').createSignedUrls(paths,3600)).forEach(x=>urls[x.path]=x.signedUrl);
  let staff=[],assigned=[];
  if(m.role==='admin'){staff=ok(await sb.from('memberships').select('user_id,profiles(full_name)').eq('company_id',c).eq('role','staff'));assigned=ok(await sb.from('project_staff').select('staff_id').eq('project_id',p.id)).map(x=>x.staff_id)}
  box.innerHTML=`<h2>${esc(p.name)}</h2><p>${esc(p.location)}. ${esc(p.stage)}, ${p.progress}% complete.</p>
  ${team?`<form id="st">${pick('Stage','stage',same(STAGES),p.stage)}${field('Progress %','progress','number',`min="0" max="100" value="${p.progress}"`)}<button>Save progress</button></form>`:''}
  ${staff.length?`<h2>Assigned staff</h2>${staff.map(s=>`<label class="inline"><input type="checkbox" data-s="${s.user_id}" ${assigned.includes(s.user_id)?'checked':''}> ${esc(s.profiles?.full_name)}</label>`).join('')}`:''}
  <h2>Milestones</h2>${miles.map(x=>`<div class="row"><b>${esc(x.title)}</b><span>${day(x.due_date)}, ${esc(x.status)}</span>${team&&x.status!=='done'?`<button class="link" data-done="${x.id}">Mark done</button>`:''}</div>`).join('')||'<p>None yet.</p>'}
  ${team?`<form id="ms">${field('Milestone','title','text','required')}${field('Due','due','date')}<button>Add milestone</button></form>`:''}
  <h2>Site updates</h2>${ups.reverse().map(u=>`<div class="row"><b>${esc(u.author_name)}, ${new Date(u.created_at).toLocaleDateString()}</b><span>${esc(u.note)}</span>${u.media.map(x=>`<img alt="Site photo" src="${esc(urls[x.path])}">`).join('')}
    ${team?`<span>Status: ${esc(u.status)}</span>`:''}${manager&&u.status==='pending'?`<p><button data-u="${u.id}" data-v="published">Approve</button> <button class="link" data-u="${u.id}" data-v="rejected">Reject</button></p>`:''}</div>`).join('')||'<p>No updates yet.</p>'}
  ${team?`<form id="up">${field('What happened on site','note','text','required')}${field('Photos','photos','file','accept="image/*" multiple')}<button>Post update</button></form>`:''}
  <h2>Documents</h2>${docs.map(d=>`<p><a href="${esc(urls[d.path])}" target="_blank" rel="noopener">${esc(d.title)}</a>${team?(d.client_visible?' (client can see)':' (team only)'):''}</p>`).join('')||'<p>None yet.</p>'}
  ${team?`<form id="dc">${field('File (under 10 MB)','file','file','required')}<label class="inline"><input type="checkbox" name="cv"> Show to client</label><button>Upload document</button></form>`:''}
  <h2>Messages</h2>${msgs.map(x=>`<p><b>${esc(x.author_name)}:</b> ${esc(x.body)}</p>`).join('')}<form id="mg">${field('Message','body','text','required')}<button>Send</button></form>`;
  const ids={company_id:c,project_id:p.id};
  const add=async(t,row)=>ok(await sb.from(t).insert({...ids,...row}));
  const put=async file=>{if(file.size>1e7)throw Error(file.name+' is over 10 MB.');const path=`${c}/${p.id}/${code()}-${file.name.replace(/[^\w.-]+/g,'_')}`;ok(await sb.storage.from('progress').upload(path,file));return path};
  const on=(id,fn)=>{const f=$(id,box);if(f)form(f,async e=>{await fn(e);await again()})};
  on('#st',async e=>ok(await sb.from('projects').update({stage:e.stage.value,progress:+e.progress.value}).eq('id',p.id)));
  on('#ms',e=>add('milestones',{title:e.title.value,due_date:e.due.value||null}));
  on('#up',async e=>{const media=[];for(const f of e.photos.files)media.push({path:await put(f)});await add('updates',{note:e.note.value,media,status:'pending'})});
  on('#dc',async e=>add('documents',{title:e.file.files[0].name,path:await put(e.file.files[0]),client_visible:e.cv.checked}));
  on('#mg',e=>add('messages',{body:e.body.value}));
  $$('[data-done]',box).forEach(b=>b.onclick=()=>run(async()=>{ok(await sb.from('milestones').update({status:'done'}).eq('id',b.dataset.done));await again()}));
  $$('button[data-u]',box).forEach(b=>b.onclick=()=>run(async()=>{ok(await sb.from('updates').update({status:b.dataset.v}).eq('id',b.dataset.u));await again()}));
  $$('[data-s]',box).forEach(t=>t.onchange=()=>run(async()=>ok(t.checked?await sb.from('project_staff').insert({...ids,staff_id:t.dataset.s}):await sb.from('project_staff').delete().eq('project_id',p.id).eq('staff_id',t.dataset.s))));
  box.scrollIntoView();
}
