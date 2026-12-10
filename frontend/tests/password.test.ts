import test from 'node:test';
import assert from 'node:assert/strict';
import {validPassword} from '../src/lib/password.ts';

test('accepts six digits and rejects short or whitespace-containing passwords',()=>{
  for(const value of ['012345','000000','1234567','가나다라마바','!?#123']) assert.equal(validPassword(value),true);
  for(const value of ['12345','123 456',' 123456','123456 ','123\t456','123\n456']) assert.equal(validPassword(value),false);
});
