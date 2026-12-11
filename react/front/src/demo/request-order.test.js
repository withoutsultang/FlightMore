import {act, fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import Demo from './Demo';

function pending() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return {promise, resolve};
}
const condition = {departure: 'ICN', destination: 'NRT', departureDate: '2027-05-12',
    returnDate: '2027-05-16', passengers: 2, maxPrice: 230000};
const saved = (id, matches = []) => ({id, condition, matches});
const response = data => ({ok: true, json: async () => data});
const original = global.fetch;
afterEach(() => { global.fetch = original; });

test('a pending restore cannot replace the latest save error or retry result', async () => {
    const old = pending();
    let posts = 0;
    global.fetch = jest.fn((url, options) => {
        if (url.endsWith('/telegram')) return Promise.resolve(response({connected: false}));
        if (options.method === 'POST') {
            posts++;
            return Promise.resolve(posts === 1 ? {ok: false} : response(saved(2)));
        }
        return url.endsWith('/1') ? old.promise : Promise.resolve(response(saved(2)));
    });
    render(<MemoryRouter initialEntries={['/demo?alert=1']}><Demo /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', {name: /조건 저장/}));
    await screen.findByRole('alert');
    await act(async () => old.resolve(response(saved(1))));
    expect(screen.queryByRole('alert')).not.toBeNull();
    expect(screen.queryByText(/조건 #1 저장/)).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: /조건 저장/}));
    await screen.findByText(/조건 #2 저장/);
    screen.getByText('조건에 맞는 샘플 항공권이 없습니다.');
    expect(screen.queryByRole('alert')).toBeNull();
});

test('an old restore failure does not replace an in-flight save status', async () => {
    const restore = pending(), save = pending();
    global.fetch = jest.fn((url, options) => {
        if (url.endsWith('/telegram')) return Promise.resolve(response({connected: false}));
        if (options.method === 'POST') return save.promise;
        return url.endsWith('/1') ? restore.promise : Promise.resolve(response(saved(2)));
    });
    render(<MemoryRouter initialEntries={['/demo?alert=1']}><Demo /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', {name: /조건 저장/}));
    await act(async () => restore.resolve({ok: false}));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', {name: '저장 중…'}).disabled).toBe(true);
    await act(async () => save.resolve(response(saved(2))));
    await screen.findByText(/조건 #2 저장/);
});

test('late restore cannot change saved group fares or exported rows after a second save', async () => {
    const stale = pending();
    let id = 10;
    const flights = [189000, 219000].map((pricePerPerson, i) => ({
        code: 'FM' + i, airline: '샘플', seats: 4, pricePerPerson,
    }));
    global.fetch = jest.fn((url, options) => {
        if (url.endsWith('/telegram')) return Promise.resolve(response({connected: false}));
        if (options.method === 'POST') {
            return Promise.resolve(response({id: ++id, condition: JSON.parse(options.body), matches: flights}));
        }
        return stale.promise;
    });
    const previousCreate = URL.createObjectURL, previousRevoke = URL.revokeObjectURL;
    const urlSpy = URL.createObjectURL = jest.fn(() => 'blob:sample');
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    async function checkSnapshot(count) {
        for (const {pricePerPerson} of flights) {
            screen.getByText('전체 예상금액 ' + (pricePerPerson * count).toLocaleString('ko-KR') + '원');
        }
        fireEvent.click(screen.getByRole('button', {name: /CSV/}));
        const blob = urlSpy.mock.calls[urlSpy.mock.calls.length - 1][0];
        const csv = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsText(blob);
        });
        expect(csv.trim().split('\r\n')).toHaveLength(3);
        for (const {pricePerPerson} of flights) {
            expect(csv).toContain([count, 230000, pricePerPerson, count * pricePerPerson, 4].join(','));
        }
    }
    try {
        render(<MemoryRouter initialEntries={['/demo?alert=1']}><Demo /></MemoryRouter>);
        expect(global.fetch.mock.calls.some(([url]) => url.endsWith('/alerts/1'))).toBe(true);
        fireEvent.change(screen.getByLabelText('인원'), {target: {value: '1'}});
        fireEvent.click(screen.getByRole('button', {name: /조건 저장/}));
        await screen.findByText(/조건 #11 저장/);
        fireEvent.change(screen.getByLabelText('인원'), {target: {value: '2'}});
        await checkSnapshot(1);
        fireEvent.click(screen.getByRole('button', {name: /조건 저장/}));
        await screen.findByText(/조건 #12 저장/);
        await checkSnapshot(2);
        await act(async () => stale.resolve(response(saved(1))));
        screen.getByText(/조건 #12 저장/);
        await checkSnapshot(2);
    } finally {
        click.mockRestore();
        URL.createObjectURL = previousCreate;
        URL.revokeObjectURL = previousRevoke;
    }
});
