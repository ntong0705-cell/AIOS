const http = require('http');

async function testStream() {
  console.log('--- STARTING STREAM DIAGNOSTIC ---');
  const startTime = Date.now();
  
  const postData = JSON.stringify({
    message: "Say something very long to test streaming behavior in detail."
  });

  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/aios/chat',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': postData.length
    }
  };

  const req = http.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    console.log(`HEADERS: ${JSON.stringify(res.headers)}`);
    
    let chunkCount = 0;
    let totalLength = 0;

    res.on('data', (chunk) => {
      chunkCount++;
      totalLength += chunk.length;
      const elapsed = Date.now() - startTime;
      console.log(`[${elapsed}ms] Received Chunk #${chunkCount}: ${chunk.length} bytes`);
      // Print first few characters to verify content
      // console.log(`Content Sample: ${chunk.toString().substring(0, 30)}...`);
    });

    res.on('end', () => {
      const totalElapsed = Date.now() - startTime;
      console.log('--- STREAM ENDED ---');
      console.log(`Total Time: ${totalElapsed}ms`);
      console.log(`Total Chunks: ${chunkCount}`);
      console.log(`Total Bytes: ${totalLength}`);
      
      if (chunkCount <= 2) {
        console.error('CRITICAL: Buffering detected! Only ' + chunkCount + ' chunks received.');
      } else {
        console.log('Success: Physical streaming confirmed via Node.js.');
      }
    });
  });

  req.on('error', (e) => {
    console.error(`Problem with request: ${e.message}`);
  });

  req.write(postData);
  req.end();
}

testStream();
