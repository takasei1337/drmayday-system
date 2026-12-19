const {test} = require('node:test');
const assert = require('node:assert/strict');

// Load the actual router and authorization middleware without connecting to databases.
for (const resource of ['db','prisma']) {
  const id = require.resolve('../src/config/' + resource);
  require.cache[id] = { id, loaded: true, exports: {} };
}
const router = require('../src/modules/doctor/doctor.routes');
for (const path of ['/patients','/patients/create']) {
  test('Only admins may create a patient via POST ' + path, () => {
    const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods.post).route;
    assert.equal(route.stack.length,2);
    for(const vai_tro of ['bac_si','benh_nhan','admin']) {
      let outcome;
      const res = {status(code){outcome=code;return this},json(){}};
      route.stack[0].handle({user:{vai_tro}},res,()=>{outcome='allowed'});
      assert.equal(outcome,vai_tro==='admin'?'allowed':403);
    }
  });
}
