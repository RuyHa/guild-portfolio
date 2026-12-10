// Run with server-only environment variables. Never prints password/key.
import { createRequire } from 'node:module'
const requireFrontend=createRequire(new URL('../../frontend/package.json',import.meta.url))
const {createClient}=requireFrontend('@supabase/supabase-js')
const {SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,OPERATOR_USERNAME,OPERATOR_PASSWORD,OPERATOR_ROLE='operator'}=process.env
if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||!OPERATOR_USERNAME||!OPERATOR_PASSWORD)throw Error('필수 환경변수 누락')
if(!/^[a-z0-9_.-]{3,40}$/.test(OPERATOR_USERNAME)||Array.from(OPERATOR_PASSWORD).length<6||/\s/u.test(OPERATOR_PASSWORD)||!['operator','admin'].includes(OPERATOR_ROLE))throw Error('아이디·비밀번호(공백 없이 6자 이상)·권한을 확인하세요.')
const s=createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})
const {data,error}=await s.auth.admin.createUser({email:`${OPERATOR_USERNAME}@guild.invalid`,password:OPERATOR_PASSWORD,email_confirm:true})
if(error)throw Error('계정 생성 실패: '+error.message)
const {error:insertError}=await s.from('operators').insert({user_id:data.user.id,username:OPERATOR_USERNAME,role:OPERATOR_ROLE})
if(insertError){await s.auth.admin.deleteUser(data.user.id);throw Error('운영진 등록 실패. DB 마이그레이션과 권한을 확인하세요.')}
console.log('운영진 계정을 생성했습니다:',OPERATOR_USERNAME)
