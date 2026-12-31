import {same} from './projects.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// Never select a desktop project by its display name or by the CLI project ID.
export function desktopTarget(job,thread,projects){
 if(!uuid.test(job.threadId)||thread.id!==job.threadId||thread.archived||
    thread.projectId!==job.project||!same(thread.cwd,job.path))return null;
 const matches=(projects||[]).filter(p=>p.rootPaths.some(path=>same(path,thread.cwd)));
 if(matches.length!==1||!uuid.test(matches[0].id))return null;
 if(job.desktopId&&job.desktopId!==matches[0].id)return null;
 return {threadId:thread.id,desktopId:matches[0].id};
}

