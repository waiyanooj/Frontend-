import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authorize} from '../src/features/auth/guards/permissionMiddleware.js';
import {navigation} from '../src/config/navigation.js';
test('anonymous and unknown roles fail closed',()=>{
  assert.equal(authorize(null,'dashboard').status,401);
  assert.equal(authorize({role:'Member'},'dashboard').status,403);
});
test('admin can access every registered feature',()=>{
  for(const [feature] of navigation.flatMap(g=>g.items))assert.equal(authorize({role:'Admin'},feature).allowed,true);
});
test('reception cannot open financial reports or change plans',()=>{
  assert.equal(authorize({role:'Receptionist'},'reports').status,403);
  assert.equal(authorize({role:'Receptionist'},'users').status,403);
  assert.equal(authorize({role:'Receptionist'},'plans').allowed,true);
  assert.equal(authorize({role:'Receptionist'},'plans',{write:true}).status,403);
  assert.equal(authorize({role:'Receptionist'},'attendance',{write:true}).allowed,true);
});
test('trainer and accountant access remains separated',()=>{
  assert.equal(authorize({role:'Trainer'},'classes',{write:true}).allowed,true);
  for(const feature of ['payments','members','reports','users','attendance'])assert.equal(authorize({role:'Trainer'},feature).status,403);
  assert.equal(authorize({role:'Accountant'},'reports').allowed,true);
  assert.equal(authorize({role:'Accountant'},'expenses',{write:true}).allowed,true);
  assert.equal(authorize({role:'Accountant'},'classes').status,403);
});
