import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStompFrame, parseStompFrames } from '../src/lib/stomp.ts';

test('buildStompFrame serializes headers and NUL-terminated body', () => {
  const frame = buildStompFrame(
    'SEND',
    { destination: '/app/comm/command', 'content-type': 'application/json' },
    '{"eventType":"MESSAGE_SEND"}',
  );
  assert.equal(
    frame,
    'SEND\ndestination:/app/comm/command\ncontent-type:application/json\n\n{"eventType":"MESSAGE_SEND"}\0',
  );
});

test('parseStompFrames parses concatenated CONNECTED and MESSAGE frames', () => {
  const payload = [
    'CONNECTED\nversion:1.2\nheart-beat:15000,15000\n\n\0',
    '\nMESSAGE\nsubscription:sub-1\ndestination:/topic/comm/user/9\n\n{"eventType":"MESSAGE_NEW","conversationId":"c-1"}\0',
  ].join('');
  const parsed = parseStompFrames(payload);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].command, 'CONNECTED');
  assert.equal(parsed[0].headers.version, '1.2');
  assert.equal(parsed[1].command, 'MESSAGE');
  assert.equal(parsed[1].headers.subscription, 'sub-1');
  assert.equal(parsed[1].headers.destination, '/topic/comm/user/9');
  assert.deepEqual(JSON.parse(parsed[1].body), { eventType: 'MESSAGE_NEW', conversationId: 'c-1' });
});
