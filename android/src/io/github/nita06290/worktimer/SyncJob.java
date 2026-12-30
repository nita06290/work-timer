package io.github.nita06290.worktimer;
import android.app.job.*;import android.content.*;
/** 電波があるときに同期する。押した直後に送れなかった分と、30分ごとの確認 */
public class SyncJob extends JobService {
  static void soon(Context c){((JobScheduler)c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(1,new ComponentName(c,SyncJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setBackoffCriteria(15000,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());}
  static void often(Context c){JobScheduler j=(JobScheduler)c.getSystemService(Context.JOB_SCHEDULER_SERVICE);for(JobInfo i:j.getAllPendingJobs())if(i.getId()==2)return;j.schedule(new JobInfo.Builder(2,new ComponentName(c,SyncJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(30*60000L).build());}
  @Override public boolean onStartJob(final JobParameters p){
    new Thread(new Runnable(){public void run(){boolean again=false;try{Net.sync(getApplicationContext());}catch(Net.Denied e){}catch(Exception e){again=p.getJobId()==1;}jobFinished(p,again);}}).start();return true;
  }
  @Override public boolean onStopJob(JobParameters p){return p.getJobId()==1;}
}
