import { renderTML } from '../pipeline';

describe('TML Nested Slot Rendering', () => {
  it('should render boxes and text inside slots', () => {
    const tml = `
<Box border="double" w="80" h="40" dir="dir-c" align="align-c" p="p-2" gap="gap-2">
  <Text c="c-1" bold="true">POKEMON</Text>
  <Box dir="dir-c" gap="gap-1" p="p-2">
    <Slot id="btn_new_game">
      <Box border="single" p="p-1" c="c-1" align="align-c">
        <Text>New Game</Text>
      </Box>
    </Slot>
    <Slot id="btn_continue">
      <Box border="single" p="p-1" c="c-1" align="align-c">
        <Text>Continue</Text>
      </Box>
    </Slot>
  </Box>
</Box>`;

    const result = renderTML(tml);
    console.log('--- NESTED SLOT RENDER ---');
    console.log(result.snapshot);

    expect(result.snapshot).toContain('POKEMON');
    expect(result.snapshot).toContain('New Game');
    expect(result.snapshot).toContain('Continue');
    // Check for nested borders (Box inside Slot inside Box)
    // The inner box has border="single"
    expect(result.snapshot).toContain('┌');
    expect(result.snapshot).toContain('┐');
  });

  it('should center align content', () => {
    const tml = `
<Box w="80" h="10" align="align-c" border="single">
  <Text>Centered Text</Text>
</Box>`;
    const result = renderTML(tml);
    console.log('--- ALIGNMENT TEST ---');
    console.log(result.snapshot);
    // The word "Centered" should start around column 35 ( (80-2-13)/2 + 1 )
    expect(result.snapshot.indexOf('Centered Text')).toBeGreaterThan(30);
  });
});
