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
  copyFileSync(new URL('./gallery-index.ts',import.meta.url),join(root,'src/index.ts'));
  const prefix=pathToFileURL(root).href+'/';
  const hooks=registerHooks({resolve(spec,ctx,next){
    if(ctx.parentURL?.startsWith(prefix)&&['sharp','undici','yauzl','yazl'].includes(spec))
      return next(pathToFileURL(requirePlugin.resolve(spec)).href,ctx);
    return next(spec,ctx);
  }});
  const {apply}=await load(join(root,'src/index.ts'));
  const controller=new AbortController(), tools={},cleanup=[],routes={};
  let gallery;
  const register=tool=>{tools[tool.name]=tool};
  const ctx={signal:controller.signal,config:{read:async()=>({schemaVersion:1,allowOriginals:true,embeddingModelId:'mock'}),save:async()=>{}},
    logger:{info(){},warn(){}},models:{list:()=>[],connection:()=>({type:'embedding',model:'mock',protocol:'openai-compatible',base_url:'https://unused.invalid/v1'})},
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
      for(const x of [{id},{mediaRef}]){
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
      assert.equal((await call({mediaRef},'other')).receipt,null);
    }
    const gaps=await request({action:'indexGaps'});
    assert.equal(gaps.missing,inputs.length);
    assert.equal(gaps.needsCaption,0);
    const id=gaps.ids[0];
    const {asset}=await request({action:'read',id});
    await request({action:'archiveMany',items:[{id,revision:asset.revision}],archived:true});
    assert.equal((await call({id})).receipt,null);
    assert.equal((await request({action:'indexGaps'})).ids.length,inputs.length-1);
    console.log('verified pictures',inputs.length,'stored + offer, scope, archive & audit');
  }finally{
    controller.abort();for(const fn of cleanup.reverse())await fn();hooks.deregister();
  }
});

