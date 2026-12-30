// Transform Astro 7 adapter's build output into the Wrangler layout consumed by
// the tested release script. Fail closed on any unknown binding or output shape.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const root = ".cloudflare/output/v1/workers/default";
const source = JSON.parse(readFileSync(root + "/worker.config.json","utf8"));
if (source.name !== "justgrabon" || source.manifest?.mainModule !== "entry.mjs")
  throw Error("Unexpected Astro worker output");
const config = {
  name: source.name,
  main: "entry.mjs",
  compatibility_date: source.compatibilityDate,
  compatibility_flags: source.compatibilityFlags,
  no_bundle: true,
  rules: [{type:"ESModule",globs:["**/*.js","**/*.mjs"]}],
  vars: {}, d1_databases:[],r2_buckets:[],send_email:[],
};
for (const [name,b] of Object.entries(source.env??{})) {
  switch (b.type) {
    case "text": config.vars[name]=b.value;break;
    case "d1": config.d1_databases.push({binding:name,database_name:b.name,database_id:b.id,migrations_dir:"../../migrations"});break;
    case "r2": config.r2_buckets.push({binding:name,bucket_name:b.name});break;
    case "send-email": config.send_email.push({name,allowed_sender_addresses:b.allowedSenderAddresses});break;
    case "assets": config.assets={binding:name,directory:"../client"};break;
    default: throw Error("Unrecognized binding type: "+b.type);
  }
}
if(config.vars.SITE_URL!=="https://justgrabon.com" || config.assets?.binding!=="ASSETS" ||
  config.d1_databases.length!==1 || config.d1_databases[0].database_name!=="justgrabon" ||
  config.r2_buckets.length!==1 || config.r2_buckets[0].bucket_name!=="justgrabon-files" ||
  config.send_email.length!==1 || config.send_email[0].name!=="EMAIL")
  throw Error("Unexpected deployment binding");
rmSync("dist",{recursive:true,force:true});mkdirSync("dist",{recursive:true});
cpSync(root+"/bundle","dist/server",{recursive:true});
cpSync(root+"/assets","dist/client",{recursive:true});
writeFileSync("dist/server/wrangler.json",JSON.stringify(config,null,2));
