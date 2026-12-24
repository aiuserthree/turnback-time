// 화면에 거는 바깥 주소. 서버와 브라우저가 함께 씁니다.
const GENRANK = 'https://www.genrank.com/ko-kr';
export const CATEGORY = 'places-travel-mountains';
export const categoryUrl = `${GENRANK}/c/${CATEGORY}`;
export const questionUrl = (slug) => `${GENRANK}/q/${slug}`;
export const mountainUrl = (name) => `${GENRANK}/e/${encodeURIComponent(name)}`;
export const updateLogUrl = 'https://github.com/aiuserthree/turnback-time/actions/workflows/weekly.yml';
