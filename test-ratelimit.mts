import { authRatelimit, checkRateLimit } from './lib/ratelimit';

async function testRateLimiting() {
  console.log('🧪 Testing Rate Limiting with Upstash Redis...\n');

  const testId = 'test-ip-addr';

  try {
    // Make 6 requests (limit is 5 per 15 minutes)
    for (let i = 1; i <= 6; i++) {
      const result = await checkRateLimit(authRatelimit, testId);
      console.log(`Request ${i}:`);
      console.log(`  ✓ Allowed: ${result.allowed}`);
      console.log(`  ✓ Remaining: ${result.remaining}`);
      console.log(`  ✓ Reset at: ${result.resetAt.toISOString()}`);
      console.log();

      if (!result.allowed) {
        console.log('🎉 Rate limiting is WORKING! Request #6 was correctly blocked.\n');
        console.log('Rate limit details:');
        console.log(`  • Error: Too Many Requests (429)`);
        console.log(
          `  • Wait time: ${Math.ceil((result.resetAt.getTime() - Date.now()) / 1000)} seconds`
        );
        return;
      }
    }

    console.log('❌ Rate limiting may not be working - all 6 requests were allowed.');
  } catch (error) {
    console.error('❌ Error testing rate limiting:');
    console.error(error instanceof Error ? error.message : String(error));
    console.log('\nPossible issues:');
    console.log('  1. Redis credentials are incorrect');
    console.log('  2. Network connection to Upstash is blocked');
    console.log('  3. UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN are not set');
  }
}

testRateLimiting();
