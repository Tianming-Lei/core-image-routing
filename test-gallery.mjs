/*! Copyright (c) 2026 iinukami and contributors.
 * SPDX-License-Identifier: AGPL-3.0-only
 * Additional terms under AGPLv3 Section 7: see LICENSE-ADDITIONAL.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,registerHooks} from 'node:module';
import {cpSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Readable} from 'node:stream';
const host=process.cwd();
const source=resolve(host,'plugins/gallery');
const load=f=>import(pathToFileURL(f));
const {temporaryDirectory}=await load(join(host,'tests/temporary-directory.ts'));
const {toolContentSnapshot}=await load(join(host,'core/tool-content.ts'));
const requirePlugin=createRequire(join(source,'package.json'));
const sharp=requirePlugin('sharp');
test('gallery_view stored & temporary pictures, original preservation and gates',async()=>{
  const root=await temporaryDirectory('whale-gallery-preview-');
  cpSync(join(source,'src'),join(root,'src'),{recursive:true});
  writeFileSync(join(root,'package.json'),'{"type":"module"}');
  const manifest=JSON.parse(readFileSync(new URL('./manifest.json',import.meta.url),'utf8'));
  for(const item of manifest.files.filter(f=>f.path.startsWith('plugins/gallery/src/')&&f.path.endsWith('.ts'))){
    copyFileSync(new URL('./'+item.source,import.meta.url),join(root,'src',item.path.split('/').at(-1)));
  }
  const prefix=pathToFileURL(root).href+'/';
  const hooks=registerHooks({resolve(spec,ctx,next){
    if(ctx.parentURL?.startsWith(prefix)&&['sharp','undici','yauzl','yazl'].includes(spec))
      return next(pathToFileURL(requirePlugin.resolve(spec)).href,ctx);
    return next(spec,ctx);
  }});
  const {apply}=await load(join(root,'src/index.ts'));
  const {Models}=await load(join(root,'src/models.ts'));
  const {primaryId}=await load(join(root,'src/vision-fallback.ts'));
  let requests=[],bad=false;
  Models.prototype.call=async function(conn,path,body,kind,signal){
    signal.throwIfAborted();
    assert.equal(conn.id,primaryId);assert.equal(kind,'vision');assert.equal(path,'/chat/completions');
    requests.push(body);
    return {choices:[{finish_reason:'stop',message:{content:bad?'':'fresh sample #'+requests.length}}]};
  };
  const controller=new AbortController(), tools={},cleanup=[],routes={};
  let gallery;
  const register=tool=>{tools[tool.name]=tool};
  const ctx={signal:controller.signal,config:{read:async()=>({schemaVersion:1,allowOriginals:true,embeddingModelId:'mock'}),save:async()=>{}},
    logger:{info(){},warn(){}},models:{list:()=>[],connection:id=>id===primaryId?{id,type:'chat',model:'Qwen/Qwen3.5-4B',api_key:'not-a-key',protocol:'openai-compatible',base_url:'https://api.siliconflow.cn/v1'}:({type:'embedding',model:'mock',protocol:'openai-compatible',base_url:'https://unused.invalid/v1'})},
    tools:{register,registerMultimodal:register},effect:fn=>cleanup.push(fn()),provide:(k,api)=>gallery=api,
    web:{page:(k,v)=>routes[k]=v,api:(k,v)=>routes[k]=v}};
  const call=async(args,session='one')=>tools.gallery_view.run(args,{id:session,signal:controller.signal});
  async function request(action){
    const req=Readable.from([Buffer.from(JSON.stringify(action))]);req.method='POST';
    let body;await routes['/plugins/gallery/action'](req,{setHeader(){},end(s){body=JSON.parse(s)}},{signal:controller.signal});
    return body;
  }
  try{
    await apply(ctx);
    const fixture=Buffer.from('47494638396101000100800000000000ffffff'+'21f904000a0000002c0000000001000100000202440100'+'21f904000a0000002c00000000010001000002024c0100'+'3b','hex');
    const inputs=[fixture,await sharp(fixture).png().toBuffer(),await sharp(fixture).webp().toBuffer(),await sharp(fixture).jpeg().toBuffer()];
    // fixture-extension
    for(const buf of inputs){
      const base64=buf.toString('base64'),meta=await sharp(buf).metadata();
      const {id}=await gallery.ingest({base64,description:'fixture',source:'temporary-test'});
      const {mediaRef}=await gallery.offerMedia({sessionId:'one',base64});
      for(const x of [{id},{mediaRef},{id:mediaRef},{id:mediaRef,mediaRef}]){
        const output=await call(x),content=toolContentSnapshot(output.content);
        assert.equal(output.receipt?.action,'gallery_view');
        const frames=content.filter(p=>p.type==='image');
        assert.equal(frames.length,Math.min(4,meta.pages??1));
        if(meta.format==='gif'||meta.pages>1){
          for(const frame of frames){
            assert.equal(frame.mimeType,'image/png');
            assert.equal((await sharp(frame.data).metadata()).format,'png');
          }
          if(buf===fixture)assert.notDeepEqual(frames[0].data,frames[1].data);
        }else if(buf.length<=4194304)assert.deepEqual(frames[0].data,buf);
      }
      assert.equal((await gallery.readMedia(id)).base64,base64);
      assert.equal((await call({mediaRef},'other')).receipt,null);assert.equal((await call({id:mediaRef},'other')).receipt,null);assert.equal((await call({id:mediaRef,mediaRef:'other'})).receipt,null);
    }
    const gaps=await request({action:'indexGaps'});
    assert.equal(gaps.missing,inputs.length);
    assert.equal(gaps.needsCaption,0);
    // Exercise the configured read-through path in a second, isolated lifecycle.
    const freshTools={},freshClean=[],freshAbort=new AbortController();
    let freshGallery;
    await apply({...ctx,signal:freshAbort.signal,config:{...ctx.config,read:async()=>({schemaVersion:1,allowOriginals:true,embeddingModelId:'mock',visionModelId:primaryId})},
      tools:{register:t=>{freshTools[t.name]=t},registerMultimodal:t=>{freshTools[t.name]=t}},
      web:{page(){},api(){}},effect:fn=>freshClean.push(fn()),provide:(k,api)=>freshGallery=api});
    try{
      const base64=fixture.toString('base64');
      const {mediaRef}=await freshGallery.offerMedia({sessionId:'one',base64});
      const {id}=await freshGallery.ingest({base64,description:'private cached text',source:'temporary-test'});
      const view=(args,sid='one')=>freshTools.gallery_view.run(args,{id:sid,signal:freshAbort.signal});
      for(const arg of [{mediaRef},{id},{id:mediaRef},{mediaRef:id}]){
        const out=await view(arg);
        assert.equal(out.receipt?.backend,'siliconflow');assert.equal(out.receipt.outcome,'described');
        assert.equal(out.receipt.sampled,2);assert.equal(out.receipt.frames,2);
        assert.equal(out.content.length,1);assert.equal(out.content[0].type,'text');
        assert.ok(out.content[0].text.includes('fresh sample #'+requests.length));
        assert.ok(!out.content[0].text.includes('fixture')&&!out.content[0].text.includes('private cached text'));
        assert.ok(!JSON.stringify(out.receipt).includes('fresh sample'));
        const sent=JSON.stringify(requests.at(-1));
        for(const marker of ['fixture','private cached text',id,mediaRef,'not-a-key'])assert.ok(!sent.includes(marker));
        const pics=requests.at(-1).messages.at(-1).content.filter(x=>x.type==='image_url');
        assert.equal(pics.length,2);assert.notEqual(pics[0].image_url.url,pics[1].image_url.url);
      }
      assert.equal(requests.length,4);
      for(const arg of [{mediaRef},{id:mediaRef},{mediaRef,id}])assert.equal((await view(arg,'different')).receipt,null);
      assert.equal(requests.length,4);
      assert.ok((await view({id,focus:'appearance'})).receipt);
      assert.ok(requests.at(-1).messages.at(-1).content[0].text.includes('耳形'));
      const test=await view({id,focus:'unknown focus'});
      assert.ok(test.content[0].text.includes('像素存在差异'));
      assert.ok(!JSON.stringify(requests.at(-1)).includes('unknown focus'));
      const alpha=await sharp({create:{width:24,height:16,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer();
      const transparent=await freshGallery.offerMedia({sessionId:'one',base64:alpha.toString('base64')});
      const transparentView=await view({mediaRef:transparent.mediaRef});
      assert.ok(transparentView.content[0].text.includes('透明区域'));
      assert.equal(transparentView.receipt.sampled,1);
      // A synthetic motion fixture verifies both axes, a still patch and reversal.
      const track=async points=>{
        const rgb=Buffer.alloc(3*100*100*points.length,255);
        function square(i,x,y,col){
          for(let j=y;j<y+16;j++)for(let k=x;k<x+16;k++){
            const off=3*(10000*i+j*100+k);rgb[off]=col;rgb[off+1]=0;rgb[off+2]=255-col;
          }
        }
        points.forEach(([x,y],i)=>{square(i,x,y,255);square(i,40,82,0)});
        const bytes=await sharp(rgb,{raw:{width:100,height:100*points.length,channels:3,pageHeight:100}}).gif({delay:100}).toBuffer();
        const o=await freshGallery.offerMedia({sessionId:'one',base64:bytes.toString('base64')});
        const result=await view({mediaRef:o.mediaRef,focus:'motion'});
        assert.equal(result.receipt.frames,points.length);
        const shown=result.content[0].text;
        assert.ok(shown.includes('中心位置基本不变') && shown.includes('从中下('));
        return shown;
      };
      assert.ok((await track([[5,5],[40,5],[75,5]])).includes('水平向右'));
      assert.ok((await track([[5,60],[5,35],[5,5]])).includes('竖直向上'));
      assert.ok(!/水平向/.test(await track([[5,5],[75,5],[20,5]])));
      bad=true;
      assert.equal((await view({id})).receipt,null);
      assert.equal(requests.length,11);
    }finally{freshAbort.abort();for(const fn of freshClean.reverse())await fn()}
    const id=gaps.ids[0];
    const offer=await gallery.offerMedia({sessionId:'one',base64:fixture.toString('base64')});
    const ref=offer.mediaRef;
    for(const args of [{mediaRef:' '+ref+' '},{mediaRef:'mediaRef='+ref},{mediaRef:ref.toUpperCase()},{id:ref.toUpperCase()},{id:'mediaRef',mediaRef:ref}]){
      assert.equal((await call(args)).receipt.temporary,true); assert.equal((await call(args,'other')).receipt,null);
    }
    for(const value of ['file:///C:/private', 'https://example.invalid', 'mediaRef='+ref+'/../abc', ref.slice(0,-2),'vis_'+'b'.repeat(48),id.slice(0,-1),'mediaRef='+ref+' '+id,'',true,{}]){
      const denied=await call({mediaRef:value});assert.equal(denied.receipt,null);assert.ok(!denied.content.some(x=>x.type==='image'));
    }
    for(const args of [{id,mediaRef:ref},{id:ref,mediaRef:id},{id:'missing',mediaRef:ref}]){
      const denied=await call(args);assert.equal(denied.receipt,null);assert.match(denied.content[0].text,/不一致/);
    }
    assert.equal((await call({mediaRef:id.toUpperCase()})).receipt.id,id);
    const {DatabaseSync}=await import('node:sqlite');
    const db=new DatabaseSync(join(root,'data/gallery.sqlite'));
    db.prepare("update offers set expires=? where id=?").run(Date.now()-60000,ref);db.close();
    for(const args of [{mediaRef:ref},{id:ref},{mediaRef:'mediaRef='+ref}])assert.equal((await call(args)).receipt,null);
    await assert.rejects(gallery.readOffer({sessionId:'one',mediaRef:ref}));
    console.log('expired refs and wrong sessions blocked; strict field conflicts and no paths');
    // A unique short ID can open a saved item, never a temporary offer.
    const short=id.slice(0,8);
    assert.equal((await call({id:short})).receipt?.id,id,'unique short ID');
    assert.equal((await call({id:id.slice(0,16).toUpperCase()})).receipt?.id,id);
    assert.equal((await call({mediaRef:short})).receipt,null);
    assert.equal((await call({id:id.slice(0,7)})).receipt,null);
    const overlap=new DatabaseSync(join(root,'data/gallery.sqlite'));
    const other=short+'f'.repeat(56);
    overlap.prepare('insert into assets(id,json,archived,meme,image) values(?,?,0,0,1)').run(other,'{}');
    assert.equal((await call({id:short})).receipt,null);
    assert.equal((await call({id})).receipt.id,id);
    overlap.prepare('delete from assets where id=?').run(other);overlap.close();
    const {asset}=await request({action:'read',id});
    await request({action:'archiveMany',items:[{id,revision:asset.revision}],archived:true});
    assert.equal((await call({id})).receipt,null);assert.equal((await call({mediaRef:id})).receipt,null);
    assert.equal((await request({action:'indexGaps'})).ids.length,inputs.length-1);
    assert.equal((await call({id:short})).receipt,null);
    console.log('verified pictures',inputs.length,'stored + offer, scope, archive & audit');
  }finally{
    controller.abort();for(const fn of cleanup.reverse())await fn();hooks.deregister();
  }
});

