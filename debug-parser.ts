import { StreamingTMLParser } from './src/aios/tml/parser';

const parser = new StreamingTMLParser();
parser.feed(`
  <Box title="Outer">
    <Stack dir="col">
      <Box title="Inner 1">First</Box>
      <Box title="Inner 2">Second</Box>
    </Stack>
  </Box>
`);
parser.flush();

console.log('snapshot:');
console.log(parser.getSnapshot());
