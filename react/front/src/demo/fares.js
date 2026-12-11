const whole = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const text = value => typeof value === 'string' ? value : '';

export function fareRows(saved) {
    const count = saved?.condition?.passengers;
    const passengers = Number.isInteger(count) && count >= 1 && count <= 9 ? count : null;
    if (!Array.isArray(saved?.matches)) return [];
    return saved.matches.filter(flight => flight && typeof flight === 'object' && !Array.isArray(flight))
        .map(flight => {
            const price = whole(flight.pricePerPerson);
            return {
                code: text(flight.code), airline: text(flight.airline), seats: whole(flight.seats),
                passengers, price, total: passengers !== null && price !== null ? whole(passengers * price) : null,
            };
        });
}

function csvCell(value) {
    if (typeof value === 'number') return String(value);
    let cell = text(value);
    if (/^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(cell)) cell = "'" + cell;
    return '"' + cell.replace(/"/g, '""') + '"';
}

export function fareCsv(condition, rows) {
    const header = ['샘플 항공편', '항공사', '출발지', '도착지', '출발일', '귀국일', '저장 인원',
        '1인 상한가(KRW)', '1인 가격(KRW)', '전체 예상금액(KRW)', '잔여 좌석'];
    const records = rows.map(row => [row.code, row.airline, text(condition?.departure), text(condition?.destination),
        text(condition?.departureDate), text(condition?.returnDate), row.passengers, whole(condition?.maxPrice),
        row.price, row.total, row.seats]);
    return '\uFEFF' + [header, ...records].map(record => record.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function downloadFares(condition, rows) {
    const blob = new Blob([fareCsv(condition, rows)], {type: 'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'flightmore-sample.csv';
    document.body.appendChild(link);
    try {
        link.click();
    } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
