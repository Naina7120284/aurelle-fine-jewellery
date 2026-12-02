import { categories, products, necklaceProducts, expandedProducts } from './catalog.js';
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
const digest = async value => hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
const now = () => Math.floor(Date.now()/1000);
const fail = (status,message) => { throw Object.assign(new Error(message),{status}); };
const must = (condition,status,message) => { if(!condition) fail(status,message); };
const json = (value,status=200,headers={}) => Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
const statuses = ['Awaiting payment','Payment failed','Paid','Processing','Shipped','Delivered','Cancelled'];
const emailOf = value => typeof value==='string' ? value.trim().toLowerCase() : '';
const validEmail = value => value.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const clean = (value,min,max,label) => {
  const text = typeof value==='string' ? value.trim() : '';
  must(text.length>=min && text.length<=max,400,label+' must be '+min+'–'+max+' characters.');
  return text;
};
const unhex = value => Uint8Array.from(value.match(/../g) || [],x=>parseInt(x,16));
const equal = (a,b) => {
  let diff = a.length ^ b.length;
  for(let i=0;i<a.length;i++) diff |= a[i] ^ (b[i] ?? 0);
  return diff===0;
};
async function passwordHash(password,salt) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},key,256));
}
async function storePassword(password) {
  const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
  return salt+':'+await passwordHash(password,salt);
}
function statement(db,sql,...args) { return db.prepare(sql).bind(...args); }
async function all(db,sql,...args) { return (await statement(db,sql,...args).all()).results; }
const first = (db,sql,...args) => statement(db,sql,...args).first();
const run = (db,sql,...args) => statement(db,sql,...args).run();
const mapProduct = row => ({...row,images:JSON.parse(row.images)});
const mapOrder = row => ({...row,cart:JSON.parse(row.cart),shipping:JSON.parse(row.shipping)});
const publicUser = row => row && ({id:row.id,name:row.name,email:row.email,role:row.role});
function seedProduct(db,id,category,name,material,price,photo,description) {
  const images=['/images/'+photo+'.webp','/images/'+photo+'-detail.webp'];
  return statement(db,'INSERT OR IGNORE INTO products (id,category,name,description,material,price,images) VALUES (?,?,?,?,?,?,?)',
    id,category,name,description,material,price*100,JSON.stringify(images));
}
let ready;
function seed(env) {
  ready ??= (async()=>{
    const db=env.DB;
    await run(db,'CREATE TABLE IF NOT EXISTS addresses (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), details TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch()))');
    const hasInitialCatalog=await first(db,"SELECT key FROM settings WHERE key='seed-v1'");
    if(!hasInitialCatalog) {
      const queries=categories.map(row=>statement(db,'INSERT OR IGNORE INTO categories VALUES (?,?,?,?)',...row));
      queries.push(...products.map(([id,category,name,material,price,photo,,description])=>
        seedProduct(db,id,category,name,material,price,photo,description)));
      for(const [id,name,email,password,role] of [
        ['store-admin','Aurelle Admin',env.ADMIN_EMAIL || 'admin@aurelle.test',env.ADMIN_PASSWORD || 'AurelleAdmin!26','admin'],
        ['demo-customer','Demo Customer','shopper@aurelle.test','AurelleShop!26','customer']
      ]) queries.push(statement(db,'INSERT OR IGNORE INTO users (id,name,email,pass,role) VALUES (?,?,?,?,?)',id,name,emailOf(email),await storePassword(password),role));
      queries.push(statement(db,"INSERT OR IGNORE INTO settings VALUES ('seed-v1')"));
      await db.batch(queries);
    }
    if(!await first(db,"SELECT key FROM settings WHERE key='seed-necklace-trio'")) {
      await db.batch([
        ...necklaceProducts.map(row=>seedProduct(db,...row)),
        statement(db,"INSERT OR IGNORE INTO settings VALUES ('seed-necklace-trio')"),
      ]);
    }
    if(!await first(db,"SELECT key FROM settings WHERE key='seed-expanded-jewellery'")) {
      await db.batch([
        ...expandedProducts.map(row=>seedProduct(db,...row)),
        statement(db,"INSERT OR IGNORE INTO settings VALUES ('seed-expanded-jewellery')"),
      ]);
    }
  })().catch(error=>{ready=undefined;throw error;});
  return ready;
}
async function body(req) {
  must(req.headers.get('content-type')?.startsWith('application/json'),415,'Send JSON data.');
  const raw=await req.text();
  must(raw.length<=24000,413,'Request is too large.');
  let data;
  try { data=JSON.parse(raw); } catch { fail(400,'Invalid JSON.'); }
  must(data && typeof data==='object' && !Array.isArray(data),400,'Invalid request.');
  return data;
}
const tokenFrom = req => req.headers.get('cookie')?.match(/(?:^|;\s*)aurelle=([a-f0-9]{64})(?:;|$)/)?.[1];
async function session(req,db) {
  const token=tokenFrom(req);
  return token ? first(db,'SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?',await digest(token),now()) : null;
}
function cookie(req,value,age) {
  return 'aurelle='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(new URL(req.url).protocol==='https:'?'; Secure':'');
}
async function signIn(req,db,user) {
  const previous=tokenFrom(req);
  const value=hex(crypto.getRandomValues(new Uint8Array(32)));
  const age=60*60*24*7;
  await db.batch([
    statement(db,'DELETE FROM sessions WHERE expires<=? OR token=?',now(),previous?await digest(previous):''),
    statement(db,'INSERT INTO sessions VALUES (?,?,?)',await digest(value),user.id,now()+age)
  ]);
  return json({user:publicUser(user)},200,{'set-cookie':cookie(req,value,age)});
}
function paymentMode(env) {
  const key=env.RAZORPAY_KEY_ID || '';
  if(env.RAZORPAY_MODE==='live') return /^rzp_live_/.test(key) && env.RAZORPAY_KEY_SECRET?'razorpay-live':'unavailable';
  return /^rzp_test_/.test(key) && env.RAZORPAY_KEY_SECRET?'razorpay':'demo';
}
const enabled=env=>['razorpay','razorpay-live'].includes(paymentMode(env));
function shippingDetails(data) {
  const shipping={
    name:clean(data.name,2,80,'Recipient'),
    phone:clean(data.phone,10,15,'Phone'),
    address:clean(data.address,8,240,'Address'),
    city:clean(data.city,2,80,'City'),
    state:clean(data.state,2,80,'State'),
    pin:clean(data.pin,6,6,'PIN code')
  };
  must(/^\+?\d{10,14}$/.test(shipping.phone) && /^[1-9]\d{5}$/.test(shipping.pin),400,'Enter a valid phone number and six-digit Indian PIN code.');
  return shipping;
}
const mapAddress=row=>({id:row.id,...JSON.parse(row.details)});
async function gateway(env,path,data) {
  const headers={authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET)};
  if(data) headers['content-type']='application/json';
  let res;
  try { res=await fetch('https://api.razorpay.com/v1/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(10000)}); }
  catch { fail(502,'The payment gateway is temporarily unavailable. Please retry.'); }
  must(res.ok,502,'The payment gateway could not process the request. Please retry.');
  return res.json();
}
async function paymentProof(env,order,paymentId,signature) {
  must(paymentMode(env)===order.provider && /^pay_[A-Za-z0-9]+$/.test(paymentId||'') && /^[a-f0-9]{64}$/.test(signature||''),400,'Invalid payment details.');
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.RAZORPAY_KEY_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  must(await crypto.subtle.verify('HMAC',key,unhex(signature),encoder.encode(order.gateway_id+'|'+paymentId)),400,'Payment signature could not be verified.');
  const payment=await gateway(env,'payments/'+paymentId);
  must(payment.status==='captured' && payment.order_id===order.gateway_id && payment.amount===order.total && payment.currency==='INR',409,'Payment capture is still pending. Check your order history shortly.');
  return payment.id;
}
function imagePath(value) { return typeof value==='string' && /^\/(?:images\/[\w-]+\.webp|media\/[\w-]+\.(?:jpeg|png|webp))$/.test(value); }
async function api(req,env,url) {
  const db=env.DB;
  const path=url.pathname;
  const method=req.method;
  if(!['GET','HEAD'].includes(method)) must(req.headers.get('origin')===url.origin,403,'Request origin is not allowed.');
  await seed(env);
  if(path==='/api/catalog' && method==='GET') {
    const [collections,items]=await Promise.all([all(db,'SELECT * FROM categories ORDER BY CASE id WHEN \'gold\' THEN 0 WHEN \'silver\' THEN 1 ELSE 2 END'),all(db,'SELECT * FROM products WHERE active=1 ORDER BY rowid')]);
    return json({categories:collections,products:items.map(mapProduct)});
  }
  if(path==='/api/auth/login' && method==='POST') {
    const data=await body(req);
    const email=emailOf(data.email);
    must(validEmail(email) && typeof data.password==='string' && data.password.length<=128,400,'Enter a valid email and password.');
    const keys=['email:'+email,'ip:'+(req.headers.get('cf-connecting-ip') || 'local')];
    const time=now();
    const counters=await db.batch(keys.map(key=>statement(db,'INSERT INTO logins VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts',key,time+900,time,time)));
    must(counters[0].results[0].attempts<=10 && counters[1].results[0].attempts<=100,429,'Too many attempts. Try again in 15 minutes.');
    const user=await first(db,'SELECT * FROM users WHERE email=?',email);
    const [salt,stored]=(user?.pass || '00000000000000000000000000000000:'+('00'.repeat(32))).split(':');
    const calculated=await passwordHash(data.password,salt);
    must(user && equal(unhex(calculated),unhex(stored)) && (!data.admin || user.role==='admin'),401,'Email or password is incorrect.');
    await run(db,'DELETE FROM logins WHERE key=?',keys[0]);
    return signIn(req,db,user);
  }
  if(path==='/api/auth/register' && method==='POST') {
    const data=await body(req);
    const name=clean(data.name,2,80,'Name');
    const email=emailOf(data.email);
    must(validEmail(email),400,'Enter a valid email address.');
    must(typeof data.password==='string' && data.password.length>=10 && data.password.length<=128,400,'Use a password of 10–128 characters.');
    const user={id:crypto.randomUUID(),name,email,role:'customer'};
    const inserted=await run(db,'INSERT OR IGNORE INTO users (id,name,email,pass) VALUES (?,?,?,?)',user.id,name,email,await storePassword(data.password));
    must(inserted.meta.changes,409,'An account already uses this email.');
    return signIn(req,db,user);
  }
  const user=await session(req,db);
  if(path==='/api/me' && method==='GET') return json({user:publicUser(user),payment:paymentMode(env),wishlist:user?(await all(db,'SELECT product_id FROM wishlist WHERE user_id=?',user.id)).map(x=>x.product_id):[]});
  if(path==='/api/auth/logout' && method==='POST') {
    const token=tokenFrom(req);
    if(token) await run(db,'DELETE FROM sessions WHERE token=?',await digest(token));
    return json({},200,{'set-cookie':cookie(req,'',0)});
  }
  must(user,401,'Please sign in to continue.');
  if(path==='/api/payment/config' && method==='GET') return json({keyId:enabled(env)?env.RAZORPAY_KEY_ID:null});
  if(path==='/api/addresses' && method==='GET') {
    return json({addresses:(await all(db,'SELECT id,details FROM addresses WHERE user_id=? ORDER BY created DESC,rowid DESC',user.id)).map(mapAddress)});
  }
  if(path==='/api/addresses' && method==='POST') {
    const address=shippingDetails(await body(req));
    const id=crypto.randomUUID();
    const inserted=await run(db,'INSERT INTO addresses (id,user_id,details) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM addresses WHERE user_id=?)<20',id,user.id,JSON.stringify(address),user.id);
    must(inserted.meta.changes,409,'You can save up to 20 delivery addresses.');
    return json({address:{id,...address}},201);
  }
  const addressRoute=path.match(/^\/api\/addresses\/([\w-]+)$/);
  if(addressRoute && ['PUT','DELETE'].includes(method)) {
    const id=addressRoute[1];
    if(method==='DELETE') {
      const removed=await run(db,'DELETE FROM addresses WHERE id=? AND user_id=?',id,user.id);
      must(removed.meta.changes,404,'Saved address is unavailable.');
      return json({});
    }
    const address=shippingDetails(await body(req));
    const changed=await run(db,'UPDATE addresses SET details=? WHERE id=? AND user_id=?',JSON.stringify(address),id,user.id);
    must(changed.meta.changes,404,'Saved address is unavailable.');
    return json({address:{id,...address}});
  }
  if(path==='/api/wishlist' && method==='POST') {
    const {id,saved}=await body(req);
    must(typeof id==='string' && typeof saved==='boolean',400,'Invalid wishlist item.');
    if(saved) {
      must(await first(db,'SELECT id FROM products WHERE id=? AND active=1',id),404,'This piece is unavailable.');
      await run(db,'INSERT OR IGNORE INTO wishlist VALUES (?,?)',user.id,id);
    } else await run(db,'DELETE FROM wishlist WHERE user_id=? AND product_id=?',user.id,id);
    return json({saved});
  }
  if(path==='/api/orders' && method==='GET') return json({orders:(await all(db,'SELECT * FROM orders WHERE user_id=? ORDER BY created DESC,rowid DESC',user.id)).map(mapOrder)});
  if(path==='/api/orders' && method==='POST') {
    const data=await body(req);
    must(Array.isArray(data.items) && data.items.length>0 && data.items.length<=30,400,'Add items to your bag first.');
    must(typeof data.requestId==='string' && /^[a-f0-9-]{36}$/.test(data.requestId),400,'Invalid checkout request.');
    const id=data.requestId;
    const existing=await first(db,'SELECT * FROM orders WHERE id=? AND user_id=?',id,user.id);
    if(existing) return json({order:mapOrder(existing),keyId:enabled(env)?env.RAZORPAY_KEY_ID:null});
    const shipping=shippingDetails(data);
    const seen=new Set();
    for(const item of data.items) {
      must(item && typeof item.id==='string' && Number.isInteger(item.qty) && item.qty>=1 && item.qty<=10 && !seen.has(item.id),400,'Invalid item quantity or duplicate item.');
      seen.add(item.id);
    }
    const rows=await all(db,'SELECT id,name,price,images FROM products WHERE active=1 AND id IN ('+Array.from(seen,()=>'?').join(',')+')',...seen);
    must(rows.length===seen.size,409,'A piece is no longer available. Update your bag.');
    const cart=data.items.map(item=>{
      const row=rows.find(product=>product.id===item.id);
      return {id:row.id,name:row.name,price:row.price,qty:item.qty,image:JSON.parse(row.images)[0]};
    });
    const total=cart.reduce((sum,item)=>sum+item.price*item.qty,0);
    const provider=paymentMode(env);
    must(provider!=='unavailable',503,'Online payment is temporarily unavailable.');
    const remote=provider!=='demo'?await gateway(env,'orders',{amount:total,currency:'INR',receipt:id}):null;
    await run(db,'INSERT OR IGNORE INTO orders (id,user_id,cart,shipping,total,provider,gateway_id) VALUES (?,?,?,?,?,?,?)',id,user.id,JSON.stringify(cart),JSON.stringify(shipping),total,provider,remote?.id ?? null);
    const order=await first(db,'SELECT * FROM orders WHERE id=? AND user_id=?',id,user.id);
    must(order,409,'Please start a new checkout.');
    return json({order:mapOrder(order),keyId:enabled(env)?env.RAZORPAY_KEY_ID:null},201);
  }
  const paymentRoute=path.match(/^\/api\/orders\/([\w-]+)\/payment$/);
  if(paymentRoute && method==='POST') {
    const order=await first(db,'SELECT * FROM orders WHERE id=? AND user_id=?',paymentRoute[1],user.id);
    must(order,404,'Order is unavailable.');
    if(order.payment_id) return json({order:mapOrder(order)});
    must(['Awaiting payment','Payment failed'].includes(order.status),409,'This order is closed.');
    const data=await body(req);
    let paymentId;
    if(order.provider==='demo') {
      must(paymentMode(env)==='demo' && ['approve','decline'].includes(data.result),400,'Invalid test payment response.');
      if(data.result==='decline') {
        await run(db,"UPDATE orders SET status='Payment failed' WHERE id=? AND payment_id IS NULL AND status='Awaiting payment'",order.id);
        fail(402,'Test payment declined. You can retry from your orders.');
      }
      paymentId='demo_'+order.id;
    } else if(data.reconcile===true) {
      must(paymentMode(env)===order.provider,409,'This order’s payment mode is currently unavailable.');
      const payments=await gateway(env,'orders/'+order.gateway_id+'/payments');
      const payment=payments.items?.find(item=>item.status==='captured' && item.amount===order.total && item.currency==='INR' && item.order_id===order.gateway_id);
      must(payment,409,'No captured payment yet. Complete checkout or check again shortly.');
      paymentId=payment.id;
    } else paymentId=await paymentProof(env,order,data.paymentId,data.signature);
    await run(db,"UPDATE orders SET status='Paid',payment_id=? WHERE id=? AND payment_id IS NULL AND status IN ('Awaiting payment','Payment failed')",paymentId,order.id);
    const current=await first(db,'SELECT * FROM orders WHERE id=?',order.id);
    must(current.payment_id,409,'This order is closed.');
    return json({order:mapOrder(current)});
  }
  if(!path.startsWith('/api/admin/')) fail(404,'This action is unavailable.');
  must(user.role==='admin',403,'Administrator access is required.');
  if(path==='/api/admin/overview' && method==='GET') {
    const [items,collections,orders,customers]=await Promise.all([
      all(db,'SELECT * FROM products ORDER BY rowid DESC'),
      all(db,'SELECT * FROM categories'),
      all(db,'SELECT o.*,u.email,u.name AS customer FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created DESC,o.rowid DESC'),
      all(db,"SELECT u.id,u.name,u.email,u.created,COUNT(o.id) AS order_count,COALESCE(SUM(CASE WHEN o.payment_id IS NOT NULL THEN o.total ELSE 0 END),0) AS sales FROM users u LEFT JOIN orders o ON o.user_id=u.id WHERE u.role='customer' GROUP BY u.id ORDER BY u.created DESC")
    ]);
    return json({products:items.map(mapProduct),categories:collections,orders:orders.map(mapOrder),customers,statuses});
  }
  if(path==='/api/admin/upload' && method==='POST') {
    must(env.BUCKET,503,'Image storage is unavailable.');
    must(Number(req.headers.get('content-length') || 0)<=4_300_000,413,'Image must be 4 MB or smaller.');
    const type=req.headers.get('content-type');
    must(['image/jpeg','image/png','image/webp'].includes(type),415,'Choose a JPEG, PNG or WebP image.');
    const file=new Uint8Array(await req.arrayBuffer());
    must(file.length>12 && file.length<=4_194_304,413,'Choose a valid image up to 4 MB.');
    const signature=hex(file.slice(0,12));
    const valid={ 'image/jpeg':signature.startsWith('ffd8ff'),'image/png':signature.startsWith('89504e470d0a1a0a'),'image/webp':signature.startsWith('52494646')&&signature.endsWith('57454250') };
    must(valid[type],400,'The file does not match its image type.');
    const key=crypto.randomUUID()+'.'+type.split('/')[1];
    await env.BUCKET.put(key,file,{httpMetadata:{contentType:type}});
    return json({url:'/media/'+key},201);
  }
  const productRoute=path.match(/^\/api\/admin\/products(?:\/([\w-]+))?$/);
  if(productRoute && ['POST','PUT','DELETE'].includes(method)) {
    const id=productRoute[1] || crypto.randomUUID();
    if(method!=='POST') must(productRoute[1] && await first(db,'SELECT id FROM products WHERE id=?',id),404,'Product not found.');
    if(method==='DELETE') {
      await run(db,'UPDATE products SET active=0 WHERE id=?',id);
      return json({});
    }
    const data=await body(req);
    const name=clean(data.name,2,100,'Product name');
    const description=clean(data.description,8,2000,'Description');
    const material=clean(data.material,2,70,'Material');
    must(typeof data.category==='string' && await first(db,'SELECT id FROM categories WHERE id=?',data.category),400,'Choose a valid category.');
    must(Number.isInteger(data.price) && data.price>0 && data.price<=100_000_000,400,'Enter a price from ₹0.01 to ₹10,00,000.');
    must(Array.isArray(data.images) && data.images.length>=1 && data.images.length<=6 && data.images.every(imagePath),400,'Add one to six product images.');
    await run(db,'INSERT INTO products (id,category,name,description,material,price,images,active) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET category=excluded.category,name=excluded.name,description=excluded.description,material=excluded.material,price=excluded.price,images=excluded.images,active=excluded.active',id,data.category,name,description,material,data.price,JSON.stringify(data.images),data.active===false?0:1);
    return json({id},method==='POST'?201:200);
  }
  const categoryRoute=path.match(/^\/api\/admin\/categories\/(gold|silver|diamond)$/);
  if(categoryRoute && method==='PUT') {
    const data=await body(req);
    must(imagePath(data.image),400,'Choose a category image.');
    await run(db,'UPDATE categories SET name=?,description=?,image=? WHERE id=?',clean(data.name,2,80,'Category name'),clean(data.description,3,240,'Description'),data.image,categoryRoute[1]);
    return json({});
  }
  const statusRoute=path.match(/^\/api\/admin\/orders\/([\w-]+)$/);
  if(statusRoute && method==='PUT') {
    const {status}=await body(req);
    const order=await first(db,'SELECT status,provider FROM orders WHERE id=?',statusRoute[1]);
    must(order,404,'Order not found.');
    const transitions={Paid:['Processing'],Processing:['Shipped'],Shipped:['Delivered'],'Awaiting payment':['Cancelled'],'Payment failed':['Cancelled']};
    must(transitions[order.status]?.includes(status) && !(status==='Cancelled' && order.provider!=='demo'),409,'This order status change is unavailable.');
    const update=await run(db,'UPDATE orders SET status=? WHERE id=? AND status=?',status,statusRoute[1],order.status);
    must(update.meta.changes,409,'This order changed. Refresh and retry.');
    return json({});
  }
  fail(404,'This action is unavailable.');
}
async function fetchRequest(req,env) {
  const url=new URL(req.url);
  try {
    if(url.pathname.startsWith('/api/')) {
      must(env.DB,503,'The database is unavailable.');
      return await api(req,env,url);
    }
    if(url.pathname.startsWith('/media/')) {
      must(env.BUCKET && /^\/media\/[\w-]+\.(jpeg|png|webp)$/.test(url.pathname),404,'Image not found.');
      const object=await env.BUCKET.get(url.pathname.slice(7));
      must(object,404,'Image not found.');
      return new Response(object.body,{headers:{'content-type':object.httpMetadata.contentType,'cache-control':'public, max-age=86400','x-content-type-options':'nosniff'}});
    }
    if(typeof ASSETS==='undefined') return new Response('Run npm run build first.',{status:500});
    const route=url.pathname;
    const entry=ASSETS[route] || (!route.includes('.') && ASSETS['/index.html']);
    if(!entry) return new Response('Not found',{status:404});
    const bytes=unhexBase64(entry[1]);
    const headers=new Headers({
      'content-type':entry[0],'cache-control':/^(\/images\/|\/films\/)/.test(route)?'public, max-age=86400':'no-cache',
      'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-frame-options':'DENY'
    });
    if(entry[0]==='video/mp4') {
      headers.set('accept-ranges','bytes');
      const range=req.headers.get('range');
      if(range && req.method==='GET') {
        const match=/^bytes=(\d*)-(\d*)$/.exec(range);
        const start=match?.[1]?Number(match[1]):Math.max(0,bytes.length-Number(match?.[2]));
        const end=match?.[1] && match[2]?Math.min(bytes.length-1,Number(match[2])):bytes.length-1;
        if(!match || (!match[1] && !match[2]) || start>end || start>=bytes.length) {
          headers.set('content-range','bytes */'+bytes.length);
          return new Response(null,{status:416,headers});
        }
        headers.set('content-range','bytes '+start+'-'+end+'/'+bytes.length);
        headers.set('content-length',String(end-start+1));
        return new Response(bytes.subarray(start,end+1),{status:206,headers});
      }
      headers.set('content-length',String(bytes.length));
    }
    return new Response(req.method==='HEAD'?null:bytes,{headers});
  } catch(error) {
    if(!error.status) console.error(error);
    return json({error:error.status?error.message:'Something went wrong. Please try again.'},error.status || 500);
  }
}
function unhexBase64(data) { return Uint8Array.from(atob(data),char=>char.charCodeAt(0)); }
export default {fetch:fetchRequest};
