import pg from 'pg';
import {localUrl} from './local-url.mjs';
import {seedSample} from './seed-sample-core.mjs';
import {sampleState} from '../../frontend/src/demo/sample.ts';
const client=new pg.Client({connectionString:localUrl(process.env.LOCAL_DATABASE_URL)});
try{await client.connect();console.log('Synthetic sample inserted:',await seedSample(client,sampleState()));}
finally{await client.end();}
