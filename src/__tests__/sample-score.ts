import { loadResumeFromFixture } from '../lib/fixture-loader';
import { loadFixtureJobs } from '../lib/scraper/fixtureJobLoader';
import { processRawJobs } from '../lib/scraper/jdParser';
import { scoreJobRuleBased } from '../lib/matcher/rubricScorer';

async function main() {
  const resume = await loadResumeFromFixture();
  const rawRecords = loadFixtureJobs();
  const { dedupeResult } = processRawJobs(rawRecords);

  // Get first job
  const job1 = dedupeResult.unique[0];
  const score1 = scoreJobRuleBased(job1, resume);

  console.log('Job 1:');
  console.log(JSON.stringify(score1, null, 2));

  // Get a weak-fit job
  const weakJob = dedupeResult.unique.find(j => j.title.includes('프론트엔드'));
  if (weakJob) {
    const weakScore = scoreJobRuleBased(weakJob, resume);
    console.log('\nWeak-fit Job:');
    console.log(JSON.stringify(weakScore, null, 2));
  }
}

main().catch(console.error);
