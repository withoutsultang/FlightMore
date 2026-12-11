import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import Demo from './Demo';

const condition = {departure: 'ICN', destination: 'NRT', departureDate: '2027-05-12',
    returnDate: '2027-05-16', maxPrice: 230000, passengers: 2};
const matches = [189000, 219000].map((pricePerPerson, i) => ({
    code: 'FM10' + i, airline: '샘플', seats: 4, pricePerPerson,
}));

function mount(flights) {
    let saved = {id: 1, condition, matches: flights};
    global.fetch = jest.fn(async (url, options) => {
        if (options.method === 'POST') saved = {...saved, id: 2, condition: JSON.parse(options.body)};
        return {ok: true, json: async () => url.endsWith('/telegram') ? {connected: false} : saved};
    });
    render(<MemoryRouter initialEntries={['/demo?alert=1']}><Demo /></MemoryRouter>);
}
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });

test('restored result and CSV keep saved count until resubmission', async () => {
    mount(matches);
    await screen.findByText('전체 예상금액 378,000원');
    screen.getByText('전체 예상금액 438,000원');
    fireEvent.change(screen.getByLabelText('인원'), {target: {value: '3'}});
    screen.getByText('전체 예상금액 378,000원');
    URL.createObjectURL = jest.fn(() => 'blob:sample');
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
        expect(this.download).toBe('flightmore-sample.csv');
    });
    fireEvent.click(screen.getByRole('button', {name: /CSV/}));
    expect(click).toHaveBeenCalledTimes(1);
    const blob = URL.createObjectURL.mock.calls[0][0];
    const csv = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsText(blob);
    });
    expect(csv).toContain(',2,230000,189000,378000,4');
    expect(csv).toContain(',2,230000,219000,438000,4');
    fireEvent.click(screen.getByRole('button', {name: /조건 저장/}));
    await screen.findByText('전체 예상금액 567,000원');
    await waitFor(() => expect(screen.queryByText('전체 예상금액 378,000원')).toBeNull());
});

test('empty result disables download', async () => {
    mount([]);
    await screen.findByText('조건에 맞는 샘플 항공권이 없습니다.');
    expect(screen.getByRole('button', {name: /CSV/}).disabled).toBe(true);
});
