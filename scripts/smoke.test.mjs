import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {worker,environment} from './local.mjs';

test('catalog, login, wishlist, rejected and approved payment, admin order and product management',async()=>{
  const temp=mkdtempSync(join(tmpdir(),'aurelle-'));
  const env=environment(':memory:',temp);
  const origin='http://aurelle.test';
  async function call(path,method='GET',data,cookie,expected=200) {
    const res=await worker.fetch(new Request(origin+'/api'+path,{method,headers:{
      origin,...(data!==undefined?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{})
    },body:data===undefined?undefined:JSON.stringify(data)}),env);
    const payload=await res.json();
    assert.equal(res.status,expected,JSON.stringify(payload));
    return {...payload,cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  try {
    const catalog=await call('/catalog');
    assert.equal(catalog.categories.length,3);
    assert.ok(catalog.products.every(p=>p.images.length===2));
    const additions=catalog.products.filter(p=>p.images[0].startsWith('/images/catalog/'));
    for(const material of ['gold','diamond','silver']) {
      assert.equal(additions.filter(p=>p.category===material).length,10);
    }
    for(const product of additions) {
      for(const photo of product.images) {
        const response=await worker.fetch(new Request(origin+photo));
        assert.equal(response.status,200,photo);
        assert.equal(response.headers.get('content-type'),'image/webp',photo);
      }
    }
    const page=await worker.fetch(new Request(origin+'/'));
    assert.equal(page.status,200);
    assert.match(await page.text(),/Aurelle Fine Jewellery/);
    const image=await worker.fetch(new Request(origin+catalog.products[0].images[0]));
    assert.equal(image.status,200);
    const {cookie:shopper}=await call('/auth/register','POST',{name:'Sample Buyer',email:'buyer@example.test',password:'ExampleBuyer123'});
    await call('/admin/overview','GET',undefined,shopper,403);
    await call('/wishlist','POST',{id:'aria-hoops',saved:true},shopper);
    assert.deepEqual((await call('/me','GET',undefined,shopper)).wishlist,['aria-hoops']);
    const input={requestId:crypto.randomUUID(),name:'Sample Buyer',phone:'9999999999',address:'Flat 4, Example Street',city:'Bhopal',state:'Madhya Pradesh',pin:'462001',items:[{id:'aria-hoops',qty:2,price:1}]};
    await call('/orders','POST',{...input,pin:'999'},shopper,400);
    const {order}=await call('/orders','POST',input,shopper,201);
    assert.equal(order.total,5780000);
    assert.equal((await call('/orders','POST',input,shopper)).order.id,order.id);
    await call('/orders/'+order.id+'/payment','POST',{result:'decline'},shopper,402);
    const confirmation=await call('/orders/'+order.id+'/payment','POST',{result:'approve'},shopper);
    assert.equal(confirmation.order.status,'Paid');
    const replay=await call('/orders/'+order.id+'/payment','POST',{result:'approve'},shopper);
    assert.equal(replay.order.payment_id,confirmation.order.payment_id);
    const {cookie:other}=await call('/auth/login','POST',{email:'shopper@aurelle.test',password:'AurelleShop!26'});
    assert.equal((await call('/orders','GET',undefined,other)).orders.length,0);
    await call('/addresses','POST',{...input,pin:'000000'},shopper,400);
    const {address}=await call('/addresses','POST',input,shopper,201);
    assert.deepEqual((await call('/addresses','GET',undefined,shopper)).addresses,[address]);
    assert.deepEqual((await call('/addresses','GET',undefined,other)).addresses,[]);
    await call('/addresses/'+address.id,'PUT',input,other,404);
    await call('/addresses/'+address.id,'DELETE',undefined,other,404);
    await call('/addresses/'+address.id,'PUT',{...input,city:'Indore'},shopper);
    assert.equal((await call('/addresses','GET',undefined,shopper)).addresses[0].city,'Indore');
    await call('/addresses/'+address.id,'DELETE',undefined,shopper);
    assert.deepEqual((await call('/addresses','GET',undefined,shopper)).addresses,[]);
    assert.equal((await call('/orders','GET',undefined,shopper)).orders[0].shipping.city,input.city);

    await call('/orders/'+order.id+'/payment','POST',{result:'approve'},other,404);
    const {cookie:admin}=await call('/auth/login','POST',{email:'admin@aurelle.test',password:'AurelleAdmin!26',admin:true});
    await call('/admin/orders/'+order.id,'PUT',{status:'Shipped'},admin,409);
    for(const status of ['Processing','Shipped','Delivered']) await call('/admin/orders/'+order.id,'PUT',{status},admin);
    const upload=await worker.fetch(new Request(origin+'/api/admin/upload',{method:'POST',headers:{origin,cookie:admin,'content-type':'image/webp'},body:readFileSync('public/images/4.webp')}),env);
    assert.equal(upload.status,201);
    const {url}=await upload.json();
    const stored=await worker.fetch(new Request(origin+url),env);
    assert.equal(stored.headers.get('content-type'),'image/webp');
    const data={name:'Test ring',category:'gold',description:'A sample product for testing.',material:'18K Gold',price:100000,images:[url]};
    const added=await call('/admin/products','POST',data,admin,201);
    await call('/admin/products/'+added.id,'PUT',{...data,price:120000},admin);
    assert.equal((await call('/catalog')).products.find(p=>p.id===added.id).price,120000);
    await call('/admin/products/'+added.id,'DELETE',undefined,admin);
    assert.ok(!(await call('/catalog')).products.some(p=>p.id===added.id));
    await call('/admin/categories/gold','PUT',{name:'Gold Ornaments',description:'Updated collection description.',image:url},admin);
    assert.equal((await call('/catalog')).categories[0].image,url);
    const overview=await call('/admin/overview','GET',undefined,admin);
    assert.equal(overview.orders[0].status,'Delivered');
    assert.equal(overview.customers.find(c=>c.email==='buyer@example.test').sales,order.total);
    const forged=await worker.fetch(new Request(origin+'/api/auth/logout',{method:'POST',headers:{origin:'https://another.example',cookie:admin}}),env);
    assert.equal(forged.status,403);
    env.RAZORPAY_MODE='live';
    assert.equal((await call('/me','GET',undefined,shopper)).payment,'unavailable');
    await call('/orders','POST',{...input,requestId:crypto.randomUUID()},shopper,503);
    env.RAZORPAY_KEY_ID='rzp_live_fake';
    env.RAZORPAY_KEY_SECRET='fake-test-secret';
    const originalFetch=globalThis.fetch;
    globalThis.fetch=async url=>{
      if(url==='https://api.razorpay.com/v1/orders') return Response.json({id:'order_LiveTest'});
      if(url==='https://api.razorpay.com/v1/payments/pay_LiveTest') return Response.json({
        id:'pay_LiveTest',order_id:'order_LiveTest',status:'captured',currency:'INR',amount:order.total
      });
      throw new Error('Unexpected gateway call');
    };
    try {
      const payment=await call('/orders','POST',{...input,requestId:crypto.randomUUID()},shopper,201);
      assert.equal(payment.order.provider,'razorpay-live');
      assert.equal(payment.keyId,env.RAZORPAY_KEY_ID);
      await call('/orders/'+payment.order.id+'/payment','POST',{paymentId:'pay_LiveTest',signature:'0'.repeat(64)},shopper,400);
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.RAZORPAY_KEY_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const signature=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('order_LiveTest|pay_LiveTest'))).toString('hex');
      assert.equal((await call('/orders/'+payment.order.id+'/payment','POST',{paymentId:'pay_LiveTest',signature},shopper)).order.status,'Paid');
    } finally {globalThis.fetch=originalFetch;}
    await call('/auth/logout','POST',undefined,admin);
    await call('/admin/overview','GET',undefined,admin,401);
  } finally {rmSync(temp,{recursive:true,force:true});}
});
