// Check the existing web contract before building the Garmin prototype.
// This is a drift guard, not proof of equivalence of the native implementation.
const assert = require('node:assert/strict');
const { cues, anchors, rhythmCode } = require('../../public/watch-alerts.js');
const snapshot = (t, cycle=0, adr=null) => ({t,cycle,adr,wall:t*1000,hidden:false});
assert.deepEqual(cues(snapshot(104),snapshot(105)),['precharge']);
assert.deepEqual(cues(snapshot(119),snapshot(120)),['cycle']);
assert.deepEqual(cues(snapshot(224),snapshot(225)),['precharge']);
assert.deepEqual(cues(snapshot(239,0,0),snapshot(240,0,0)),['cycle','adrenaline']);
assert.deepEqual(anchors([[10,'V'],[20,'a'],[25,'v'],[30,'m']]),{cycle:10,adr:20});
assert.equal(rhythmCode([],15,'V'),'v');
assert.equal(rhythmCode([],16,'V'),'V');
assert.equal(rhythmCode([[20,'c']],30,'N'),'n');
console.log('Web reference timing and event contract matches Garmin prototype specifications.');
