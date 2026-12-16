export function roundExitWarnings(summary) {
  const warningText = {
    invalid_exit_time: '저장된 퇴근시간을 확인해주세요.',
    no_donation_time: '유효한 후원 시간이 없어 방송일을 확인할 수 없습니다.',
    uncertain_broadcast_day: '최초 후원이 오전이거나 후원이 여러 방송일에 걸쳐 있어 방송일을 확인할 수 없습니다.',
    settings_unavailable: '퇴근시간 설정을 불러오지 못했습니다. 새로고침으로 다시 시도해주세요.'
  };
  return [
    warningText[summary?.warning],
    summary?.missing_time_count > 0
      ? `시간을 확인할 수 없는 후원 ${summary.missing_time_count}건은 일반 후원으로 집계합니다.`
      : null
  ].filter(Boolean);
}
