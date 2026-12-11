import {fareCsv, fareRows} from './fares';

const rowsFor = (price, passengers) => fareRows({condition: {passengers}, matches: [{pricePerPerson: price}]});

test('integer KRW only, including zero, with safe multiplication', () => {
    expect(rowsFor(0, 2)[0].total).toBe(0);
    for (const value of [null, '189000', -1, Infinity, NaN, 1.5]) {
        expect(rowsFor(value, 2)[0]).toMatchObject({price: null, total: null});
    }
    for (const count of [null, '2', 0, 10, 1.5]) expect(rowsFor(189000, count)[0].total).toBeNull();
    expect(rowsFor(Number.MAX_SAFE_INTEGER, 2)[0].total).toBeNull();
});

test('empty or malformed results produce no records or invented prices', () => {
    for (const saved of [null, {}, {matches: {}}, {matches: [null, false, 'bad', []]}]) {
        expect(fareRows(saved)).toEqual([]);
    }
    expect(fareCsv({}, []).trim().split('\r\n')).toHaveLength(1);
});

test('CSV quotes embedded quotes, commas and newlines, neutralizes formulas and excludes extra fields', () => {
    const condition = {passengers: 2, departure: '@route', token: 'PRIVATE'};
    const rows = fareRows({condition, matches: [{code: ' =2+2', airline: 'A,"B"\nC', pricePerPerson: 189000, email: 'PRIVATE'}]});
    const csv = fareCsv(condition, rows);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\' =2+2","A,""B""\nC","\'@route"');
    expect(csv).toContain(',2,"",189000,378000,');
    expect(csv).not.toContain('PRIVATE');
    for (const value of ['+1', '-2', '\t=1', '\r=1', '\n@x', '  =SUM(1)', '＝2']) {
        expect(fareCsv({departure: value}, rows)).toContain('"\'' + value + '"');
    }
});
