import { t } from '../i18n/index.js';

export const TYPE_NAMES = {
  get choice() {
    return t('객관식');
  },
  get scale() {
    return t('척도');
  },
  get short() {
    return t('주관식');
  },
};

/** 선생님 목록에 보일 보기. 정답이 있으면 함께 적는다. */
export const optionSummary = ({ options, answer }) =>
  options.join(' / ') + (answer === null ? '' : t(' · 정답: {1}', options[answer]));
