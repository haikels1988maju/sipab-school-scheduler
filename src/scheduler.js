export const overlaps=(a,b)=>a.day_of_week===b.day_of_week&&a.start_minute<b.end_minute&&b.start_minute<a.end_minute;
export function findConflicts(candidate,existing){return existing.filter(x=>overlaps(candidate,x)).flatMap(x=>[
...(x.teacher_id===candidate.teacher_id?[{type:'Guru',item:x}]:[]),
...(x.class_group_id===candidate.class_group_id?[{type:'Kelas',item:x}]:[]),
...(candidate.room_id&&x.room_id===candidate.room_id?[{type:'Ruangan',item:x}]:[])])}
export function generateSchedule({assignments,daySlots,existing=[],maxNodes=100000}){
 const tasks=assignments.flatMap(a=>Array.from({length:+a.periods_per_week},()=>a)).sort((a,b)=>(a.available_days?.length||5)*(a.available_slots?.length||10)-(b.available_days?.length||5)*(b.available_slots?.length||10));
 const placed=[...existing],result=[];let nodes=0,deepest=0;
 const options=a=>daySlots.filter(s=>(!a.available_days?.length||a.available_days.includes(s.day_of_week))&&(!a.available_slots?.length||a.available_slots.includes(s.slot_number))).map(s=>({...s,teacher_id:a.teacher_id,class_group_id:a.class_group_id,subject_id:a.subject_id,room_id:a.room_id||null,assignment_id:a.id}));
 function walk(i){if(i===tasks.length)return true;if(++nodes>maxNodes)return false;deepest=Math.max(deepest,i);for(const c of options(tasks[i])){if(findConflicts(c,placed).length)continue;placed.push(c);result.push(c);if(walk(i+1))return true;placed.pop();result.pop()}return false}
 const success=walk(0);return{success,schedules:success?result:[],totalTasks:tasks.length,placedTasks:success?result.length:deepest,nodes,message:success?`Berhasil menempatkan ${tasks.length} sesi tanpa bentrok.`:`Belum ditemukan solusi lengkap (${deepest}/${tasks.length} sesi). Tambah slot, guru, atau ruangan; periksa kembali alokasi JP.`}
}
