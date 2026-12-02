const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const station = 1046664001931;
function order(type_id, price, volume_remain, extra) {
  return { type_id, price, volume_remain, is_buy_order: true, location_id: station, ...extra };
}

function run(orders, history) {
  const writes = new Map();
  const ctx = vm.createContext({
    Market: { marketUALX: { structure_id: station } },
    Eve: { getStructureMarketOrders(id) {
      assert.equal(id, station);
      if (!orders) throw new Error('market offline');
      return { data: orders };
    } },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => history.get(k), setProperty: (k, v) => history.set(k, v)
    }) },
    SpreadsheetApp: { getActive: () => ({ toast() {} }) },
    pricelistSheet: { getRange: (r, c) => ({ setValues: v => writes.set(`${r}:${c}`, v[0]) }) }
  });
  for (const f of ['Ore.gs', 'Ceník.gs']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'ZAMEK', 'SCRIPTS', f), 'utf8'), ctx);
  }
  const ice = ['Blue Ice', 16264, 'Blue Ice', 'Ice', 'Asteroid'];
  ice[34] = JSON.stringify(['Heavy Water', 'Liquid Ozone', 'Strontium Clathrates', 'Oxygen Isotopes']
    .map(typeName => ({ typeName, quantity: 2, portionSize: 1 })));
  const productNames = ['Heavy Water', 'Liquid Ozone', 'Strontium Clathrates', 'Oxygen Isotopes'];
  ctx.priceList.init = () => {
    ctx.priceList.l_data = [ice, ...productNames.map(n => [n, null, n, 'Ice Product', 'Material'])];
  };
  ctx.priceList.getPrice = () => ({ jitaBuyTop5: 10, jitaSellTop5: 20, jitaSplitTop5: 15, eveAdjusted: 5 });
  ctx.pricelistCalculateOre();
  return writes;
}

test('direct buyouts and raw ice share local volume-weighted prices, except isotopes', () => {
  const history = new Map();
  const orders = [
    order(16272, 200, 1), order(16272, 100, 99),
    order(16272, 900, 100, { location_id: 1 }), order(16272, 800, 100, { is_buy_order: false }),
    order(16273, 30, 20), order(16275, 40, 20)
  ];
  const verify = (w, ozone) => {
    assert.deepEqual(Array.from(w.get('3:8')), ['=I3 *0,95', 120]);
    assert.deepEqual(Array.from(w.get('4:8')), ['=I4 *0,95', ozone]);
    assert.deepEqual(Array.from(w.get('5:8')), ['=I5 *0,95', 40]);
    assert.deepEqual(Array.from(w.get('2:8')), ['=I2', 1.8 * (120 + ozone + 40 + 10)]);
    assert.equal(w.has('6:8'), false);
  };
  verify(run(orders, history), 30);
  verify(run([order(16273, 50, 1)], history), 50);
  verify(run(null, history), 50);
});

test('missing first quote invalidates only dependent buyouts instead of using Jita', () => {
  const w = run([order(16273, 30, 20)], new Map());
  assert.equal(w.get('2:8')[1], '=NA()');
  assert.equal(w.get('3:8')[1], '=NA()');
  assert.equal(w.get('4:8')[1], 30);
});
