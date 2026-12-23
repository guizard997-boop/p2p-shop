require('dotenv').config();
const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const app=express(),E=process.env;
app.use(express.urlencoded({extended:true}));app.use(express.json());
app.use(express.static(path.join(__dirname,'public')));

const DB=path.join(__dirname,'orders.json');
const load=()=>fs.existsSync(DB)?JSON.parse(fs.readFileSync(DB)):{};
const save=d=>fs.writeFileSync(DB,JSON.stringify(d,null,1));
const catalog=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'catalog.json')));
const findVideo=id=>{for(const c of catalog().categories)for(const v of c.videos)if(v.id===id)return v;};

// FreedomPay подпись: md5(имя_скрипта;значения_по_алфавиту_ключей;secret)
const md5=s=>crypto.createHash('md5').update(s).digest('hex');
const sign=(script,p)=>md5([script,...Object.keys(p).filter(k=>k!=='pg_sig').sort().map(k=>p[k]),E.FP_SECRET].join(';'));

// Каталог (без имён файлов)
app.get('/api/catalog',(req,res)=>res.json(catalog().categories.map(c=>({id:c.id,name:c.name,videos:c.videos.map(({id,title,price})=>({id,title,price}))}))));

// Создание заказа и переход на оплату
app.post('/api/pay',async(req,res)=>{
  try{
    const {videoId,email}=req.body,v=findVideo(videoId);
    if(!v||!/^\S+@\S+\.\S+$/.test(email||''))return res.status(400).json({error:'Неверные данные'});
    const orderId=crypto.randomBytes(16).toString('hex');
    const db=load();db[orderId]={videoId,email,amount:v.price,paid:false,created:Date.now()};save(db);
    const p={pg_merchant_id:E.FP_MERCHANT_ID,pg_amount:v.price,pg_currency:E.FP_CURRENCY||'USD',pg_order_id:orderId,
      pg_description:'Video course '+v.title.en,pg_salt:crypto.randomBytes(8).toString('hex'),
      pg_result_url:E.BASE_URL+'/fp/result',pg_success_url:E.BASE_URL+'/success.html?order='+orderId,
      pg_failure_url:E.BASE_URL+'/?failed=1',pg_user_contact_email:email,pg_request_method:'POST'};
    p.pg_sig=sign('init_payment.php',p);
    const r=await fetch(E.FP_API+'/init_payment.php',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(p)});
    const xml=await r.text();
    const url=(xml.match(/<pg_redirect_url>(.*?)<\/pg_redirect_url>/)||[])[1];
    if(!url)return res.status(502).json({error:'Платёжка не вернула ссылку',xml});
    res.json({url:url.replace(/&amp;/g,'&')});
  }catch(e){res.status(500).json({error:e.message});}
});

// Callback от FreedomPay (result_url)
app.all('/fp/result',(req,res)=>{
  const p={...req.query,...req.body},script='result';
  const reply=(status,desc)=>{const o={pg_status:status,pg_description:desc,pg_salt:crypto.randomBytes(6).toString('hex')};
    o.pg_sig=sign(script,o);res.type('xml').send('<?xml version="1.0" encoding="utf-8"?><response>'+Object.entries(o).map(([k,v])=>`<${k}>${v}</${k}>`).join('')+'</response>');};
  if(p.pg_sig!==sign(script,p))return reply('error','bad signature');
  const db=load(),o=db[p.pg_order_id];
  if(!o)return reply('rejected','no order');
  if(p.pg_result==='1'){o.paid=true;o.paidAt=Date.now();save(db);return reply('ok','paid');}
  reply('ok','failed noted');
});

// Данные заказа для страницы успеха
app.get('/api/order/:id',(req,res)=>{
  const o=load()[req.params.id];if(!o)return res.status(404).json({error:'Не найден'});
  const v=findVideo(o.videoId);
  res.json({paid:o.paid,title:v&&v.title,downloadUrl:o.paid?`/download/${req.params.id}`:null});
});

// Скачивание только после оплаты
app.get('/download/:id',(req,res)=>{
  const o=load()[req.params.id];
  if(!o||!o.paid)return res.status(403).send('Оплата не подтверждена');
  const v=findVideo(o.videoId);
  const f=path.join(__dirname,'videos',path.basename(v.file));
  if(!fs.existsSync(f))return res.status(404).send('Файл не найден');
  res.download(f);
});

// ===== АДМИНКА =====
const sessions=new Set();
const cookie=req=>Object.fromEntries((req.headers.cookie||'').split(';').map(c=>c.trim().split('=')).filter(a=>a[0]));
const auth=(req,res,next)=>sessions.has(cookie(req).adm)?next():res.status(401).json({error:'auth'});
const saveCat=c=>fs.writeFileSync(path.join(__dirname,'catalog.json'),JSON.stringify(c,null,1));
app.post('/admin/login',(req,res)=>{
  if(!E.ADMIN_PASSWORD||req.body.password!==E.ADMIN_PASSWORD)return res.status(403).json({error:'Неверный пароль'});
  const t=crypto.randomBytes(24).toString('hex');sessions.add(t);
  res.setHeader('Set-Cookie',`adm=${t}; HttpOnly; Path=/; SameSite=Strict`);res.json({ok:true});
});
app.get('/admin/api/catalog',auth,(req,res)=>res.json(catalog()));
app.post('/admin/api/category',auth,(req,res)=>{
  const c=catalog(),id=Math.max(0,...c.categories.map(x=>x.id))+1;
  c.categories.push({id,name:{ru:req.body.nameRu||('Категория '+id),en:req.body.nameEn||req.body.nameRu||('Category '+id)},videos:[]});saveCat(c);res.json({id});
});
app.put('/admin/api/category/:id',auth,(req,res)=>{
  const c=catalog(),k=c.categories.find(x=>x.id===Number(req.params.id));
  if(!k)return res.status(404).json({error:'no category'});
  k.name={ru:req.body.nameRu||(k.name&&k.name.ru)||'',en:req.body.nameEn||req.body.nameRu||(k.name&&k.name.en)||''};
  saveCat(c);res.json({ok:true});
});
app.delete('/admin/api/category/:id',auth,(req,res)=>{
  const c=catalog();c.categories=c.categories.filter(x=>x.id!==Number(req.params.id));saveCat(c);res.json({ok:true});
});
app.post('/admin/api/video',auth,(req,res)=>{
  const {categoryId,titleRu,titleEn,price,file}=req.body,c=catalog();
  const cat=c.categories.find(x=>x.id===Number(categoryId));
  if(!cat||!file||!(Number(price)>0))return res.status(400).json({error:'Проверьте поля'});
  cat.videos.push({id:'v'+Date.now(),title:{ru:titleRu||'Урок',en:titleEn||titleRu||'Lesson'},price:Number(price),file:path.basename(file)});
  saveCat(c);res.json({ok:true});
});
app.delete('/admin/api/video/:id',auth,(req,res)=>{
  const c=catalog();c.categories.forEach(x=>x.videos=x.videos.filter(v=>v.id!==req.params.id));saveCat(c);res.json({ok:true});
});
// Загрузка видео потоком (большие файлы)
app.put('/admin/api/upload',auth,(req,res)=>{
  const raw=path.basename(String(req.query.name||'')).replace(/[^\w.\-]/g,'_');
  if(!/\.(mp4|mov|mkv|webm)$/i.test(raw))return res.status(400).json({error:'Только mp4, mov, mkv, webm'});
  const f=Date.now()+'-'+raw;fs.mkdirSync(path.join(__dirname,'videos'),{recursive:true});
  const ws=fs.createWriteStream(path.join(__dirname,'videos',f));
  req.pipe(ws);ws.on('finish',()=>res.json({file:f}));ws.on('error',e=>res.status(500).json({error:e.message}));
});
app.get('/admin/api/orders',auth,(req,res)=>{
  const db=load();
  res.json(Object.entries(db).map(([id,o])=>({id,email:o.email,amount:o.amount,paid:o.paid,created:o.created,video:(findVideo(o.videoId)||{title:{ru:'?'}}).title.ru})).sort((a,b)=>b.created-a.created));
});

app.listen(E.PORT||3000,()=>console.log('Сайт запущен на порту',E.PORT||3000));
