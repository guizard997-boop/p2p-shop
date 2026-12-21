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
app.get('/api/catalog',(req,res)=>res.json(catalog().categories.map(c=>({id:c.id,videos:c.videos.map(({id,title,price})=>({id,title,price}))}))));

// Создание заказа и переход на оплату
app.post('/api/pay',async(req,res)=>{
  try{
    const {videoId,email}=req.body,v=findVideo(videoId);
    if(!v||!/^\S+@\S+\.\S+$/.test(email||''))return res.status(400).json({error:'Неверные данные'});
    const orderId=crypto.randomBytes(16).toString('hex');
    const db=load();db[orderId]={videoId,email,amount:v.price,paid:false,created:Date.now()};save(db);
    const p={pg_merchant_id:E.FP_MERCHANT_ID,pg_amount:v.price,pg_order_id:orderId,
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

app.listen(E.PORT||3000,()=>console.log('Сайт запущен на порту',E.PORT||3000));
