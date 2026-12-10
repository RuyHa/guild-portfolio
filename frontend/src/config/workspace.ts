export const navigation = [
  {title:'길드원 평가',icon:'▦',description:'최근 1~4주 성과 · 순위'},
  {title:'길드원 관리',icon:'⇄',description:'이동 이력 · 블랙리스트'},
  {title:'길드 챗봇',icon:'◌',description:'길드 운영 질문'},
  {title:'변경 이력',icon:'◷',description:'관리 기록'},
  {title:'길컨 일정표',icon:'▣',description:'콘텐츠별 시작 · 마감 일정'},
] as const;
export function connectionLabel(url?:string){
 if(!url)return '연결 미설정';
 try{return ['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)?'로컬 DB':'운영 DB';}catch{return '연결 미설정';}
}
