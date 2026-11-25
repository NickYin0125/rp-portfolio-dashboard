import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, activeFilterCount, filtersFromParams, filtersToHash, parseHash } from './route';

const roundTrip = (hash: string) => filtersToHash(filtersFromParams(parseHash(hash).params));

describe('URL state for cross-filters and the detail panel (iteration 5)', () => {
  it('keeps signal filters and the open panel in the URL', () => {
    const f = filtersFromParams(parseHash('#/?view=streams&sig=interrupted,setup-failure&panel=risk-engine').params);
    expect(f.sig).toEqual(['interrupted', 'setup-failure']);
    expect(f.panel).toBe('risk-engine');
    expect(roundTrip('#/?sig=failed-cases&view=streams&panel=risk-engine')).toBe('#/?sig=failed-cases&view=streams&panel=risk-engine');
  });

  it('drops unknown signal values from hand-edited links', () => {
    expect(filtersFromParams(parseHash('#/?sig=failed-cases,bogus').params).sig).toEqual(['failed-cases']);
  });

  it('counts a signal filter as active but not the open panel', () => {
    expect(activeFilterCount({ ...EMPTY_FILTERS, sig: ['failed-cases'] })).toBe(1);
    expect(activeFilterCount({ ...EMPTY_FILTERS, panel: 'risk-engine' })).toBe(0);
  });

  it('a closed panel leaves no trace in the URL', () => {
    expect(filtersToHash({ ...EMPTY_FILTERS })).toBe('#/');
  });
});
