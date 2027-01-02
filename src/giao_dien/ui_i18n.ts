// UI_I18N.TS — Full trilingual dictionary (EN / 繁體中文 / VI) for the entire left 3D Digital Twin interface.
import type { Lang } from '../agent/i18n.ts';
import type { TinhHuong } from '../luat/co_che.ts';
import type { Man } from '../nguon/kho.ts';

export const MAN_LABEL: Record<Lang, Record<Man, string>> = {
  en: { live: 'Live', ai: 'AI', signals: 'Signals', arm: 'Arm', record: 'Record', baseline: 'Baseline', replay: 'Replay', wiring: 'Wiring', setup: 'Setup' },
  zh: { live: '即時', ai: 'AI', signals: '訊號', arm: '手臂', record: '錄製', baseline: '基線', replay: '回放', wiring: '接線', setup: '設定' },
  vi: { live: 'Live', ai: 'AI', signals: 'Signals', arm: 'Arm', record: 'Record', baseline: 'Baseline', replay: 'Replay', wiring: 'Wiring', setup: 'Setup' },
};

export const KIEU_LABEL: Record<Lang, Record<1 | 2 | 3, string>> = {
  en: { 1: 'Studio', 2: 'Blueprint', 3: 'Gauge' },
  zh: { 1: '攝影棚', 2: '工程圖', 3: '儀錶板' },
  vi: { 1: 'Bàn chụp', 2: 'Bản vẽ sống', 3: 'Mặt đồng hồ' },
};

export const VERDICT_LABEL: Record<Lang, Record<TinhHuong, string>> = {
  en: {
    'BINH THUONG': 'Normal',
    'TU GONG': 'Active Effort',
    'KEO QUA MUC': 'Over-extension',
    'KET CO KHI': 'Mechanical Stall',
    'BI LANH': 'Cold Stimulus',
    'CHUA RO': 'Uncertain',
  },
  zh: {
    'BINH THUONG': '正常',
    'TU GONG': '主動發力',
    'KEO QUA MUC': '過度拉伸',
    'KET CO KHI': '機械卡阻',
    'BI LANH': '低溫刺激',
    'CHUA RO': '未能確定',
  },
  vi: {
    'BINH THUONG': 'Bình thường',
    'TU GONG': 'Tự gồng',
    'KEO QUA MUC': 'Bị kéo quá mức',
    'KET CO KHI': 'Bị kẹt',
    'BI LANH': 'Bị lạnh',
    'CHUA RO': 'Chưa rõ',
  },
};

export const SCENARIO_TR: Record<Lang, Record<string, string>> = {
  en: {
    'Bình thường': 'Normal',
    'Tự gồng': 'Active Effort',
    'Bị kéo quá mức': 'Over-extension',
    'Bị kẹt': 'Mechanical Stall',
    'Bị lạnh': 'Cold Stimulus',
    'Chưa rõ': 'Uncertain',
    'Gồng rồi chống lại': 'Effort → Resist',
    'Kẹt rồi giật mình': 'Stall → Flinch',
    'Tự gồng khi duỗi': 'Effort on Extend',
  },
  zh: {
    'Bình thường': '正常',
    'Tự gồng': '主動發力',
    'Bị kéo quá mức': '過度拉伸',
    'Bị kẹt': '機械卡阻',
    'Bị lạnh': '低溫刺激',
    'Chưa rõ': '未能確定',
    'Gồng rồi chống lại': '發力後抗阻',
    'Kẹt rồi giật mình': '卡阻後驚嚇',
    'Tự gồng khi duỗi': '伸展時發力',
  },
  vi: {},
};

export function trScenario(name: string, lang: Lang): string {
  if (lang === 'vi') return name;
  return SCENARIO_TR[lang][name] ?? name;
}

export interface UiText {
  sourceConnectRealtime: string;
  sourceReplayPrefix: string;
  sourceLiveConnected: string;
  sourceLiveWaiting: string;
  qLoad: string;
  qEmg: string;
  yes: string;
  no: string;
  matrix: [string, string, string, string];
  angleLabel: string;
  currentLabel: string;
  emgTimes: [string, string];
  noBaselineTitle: string;
  noBaselineSub: string;
  waitingTitle: string;
  waitingSub: string;
  checkingTitle: string;
  checkingSub: string;
  normalSub: string;
  missingTitle: string;
  missingAngleSub: string;
  missingCurrentSub: string;
  holdFlex: string;
  holdExtend: string;
  newRun: string;
  releaseToStop: string;
  hwLocked: string;
  play: string;
  pause: string;
  replayAgain: string;
  slow4: string;
  slow2: string;
  normalSpeed: string;
  runLabel: string;
  openCsv: string;
  backToDefault: string;
  rowCurrent: string;
  rowEmg: string;
  lookWindow: string;
  markerLock: string;
  ruleUsed: string;
  baselineReady: string;
  baselineEmpty: string;
  baselineNeedMore: string;
  baselineMin3: string;
  baselineThresLoad: string;
  baselineThresEmg: string;
  baselineComfortArc: string;
  baselineReplayAnim: string;
  baselineRecord: string;
  baselineStopRec: string;
  baselineClear: string;
  baselineOpenCsv: string;
  baselineHint: string;
  setupConnect: string;
  setupDisconnect: string;
  setupConnecting: string;
  setupReconnect: string;
  setupConnectedTitle: string;
  setupDisconnectedTitle: string;
  setupConnectingTitle: string;
  setupLostTitle: string;
  setupSilentTitle: string;
  setupAngleZero: string;
  setupInvertAngle: string;
  setupSoftStop: string;
  setupM4Pin: string;
  setupEmgSite: string;
  setupStyle: string;
  setupBicep: string;
  setupForearm: string;
  setupNotConnected: string;
  setupStandbyMode: string;
  sensorFooterMissing: string;
  sensorFooterReplay: string;
  // AI-First Thesis Demo Screen (ManAI)
  aiHeadlineAlert: string;
  aiHeadlineNormal: string;
  aiSubAlert: string;
  aiSubNormal: string;
  aiColSensors: string;
  aiColModel: string;
  aiColActuator: string;
  aiSkinLabel: string;
  aiSkinStatus: string;
  aiMuscleLabel: string;
  aiMuscleAlert: string;
  aiMuscleOk: string;
  aiAngleLabel: string;
  aiAngleHint: string;
  aiCurrentLabel: string;
  aiCurrentHint: string;
  aiGateAlert: string;
  aiGateNormal: string;
  aiPwmLabel: string;
  aiRomLabel: string;
  aiActNoteAlert: string;
  aiActNoteNormal: string;
  aiBtnAdaptive: string;
  aiBtnStop: string;
  aiBtnConnect: string;
  aiBtnInspect: string;
  aiFlexMax: string;
  aiExtendMin: string;
  aiPowerLevel: string;
  aiSparkLeft: string;
  aiSparkRight: string;
  aiModelFoot: string;
}

export const UI_TEXT: Record<Lang, UiText> = {
  en: {
    sourceConnectRealtime: 'Connect hardware to stream real-time telemetry',
    sourceReplayPrefix: 'Replay:',
    sourceLiveConnected: 'Live from hardware',
    sourceLiveWaiting: 'Live: hardware disconnected',
    qLoad: 'Load heavier than normal?',
    qEmg: 'Voluntary muscle guarding?',
    yes: 'Yes',
    no: 'No',
    matrix: ['Normal', 'Active Effort', 'Stall / Over-ext.', 'Check timing'],
    angleLabel: 'Elbow angle',
    currentLabel: 'Current',
    emgTimes: ['EMG', '× rest'],
    noBaselineTitle: 'Baseline required',
    noBaselineSub: 'Record 3 relaxed runs on Baseline to calibrate normal torque.',
    waitingTitle: 'Waiting for motion',
    waitingSub: 'Hardware telemetry received. Run starts when arm moves.',
    checkingTitle: 'Verifying…',
    checkingSub: 'Anomaly detected. Waiting 1.5 s confirmation window.',
    normalSub: 'Current within relaxed band. Muscle relaxed.',
    missingTitle: 'Sensor missing',
    missingAngleSub: 'Cannot read angle sensor (AS5600).',
    missingCurrentSub: 'Cannot read current sensor (INA219).',
    holdFlex: 'Hold to flex',
    holdExtend: 'Hold to extend',
    newRun: 'New run',
    releaseToStop: 'Release to stop. Physical E-Stop cuts 12 V rail.',
    hwLocked: 'Actuator locked in firmware. Unlock in Setup.',
    play: 'Play',
    pause: 'Pause',
    replayAgain: 'Replay',
    slow4: '0.25×',
    slow2: '0.5×',
    normalSpeed: '1× speed',
    runLabel: 'Run',
    openCsv: 'Open CSV',
    backToDefault: 'Exit CSV',
    rowCurrent: 'Current',
    rowEmg: 'EMG',
    lookWindow: '1.5 s window',
    markerLock: 'Verdict',
    ruleUsed: 'Rule applied',
    baselineReady: 'Baseline ready',
    baselineEmpty: 'No baseline yet',
    baselineNeedMore: 'runs recorded',
    baselineMin3: 'Need at least 3 runs',
    baselineThresLoad: 'Load threshold (ΔI)',
    baselineThresEmg: 'EMG guarding threshold',
    baselineComfortArc: 'Comfort ROM arc',
    baselineReplayAnim: 'Replay baseline build',
    baselineRecord: 'Record relaxed run',
    baselineStopRec: 'Stop recording',
    baselineClear: 'Reset baseline',
    baselineOpenCsv: 'Open tha_long_*.csv',
    baselineHint: 'Recalibrate per person and per fitting session.',
    setupConnect: 'Connect USB',
    setupDisconnect: 'Disconnect',
    setupConnecting: 'Connecting…',
    setupReconnect: 'Reconnect',
    setupConnectedTitle: 'Hardware connected',
    setupDisconnectedTitle: 'Connect hardware',
    setupConnectingTitle: 'Connecting…',
    setupLostTitle: 'Connection lost',
    setupSilentTitle: 'No data stream',
    setupAngleZero: 'Set 0°',
    setupInvertAngle: 'Invert angle',
    setupSoftStop: 'Soft stop',
    setupM4Pin: 'M4 pin hole',
    setupEmgSite: 'EMG site',
    setupStyle: 'Theme',
    setupBicep: 'Biceps',
    setupForearm: 'Forearm',
    setupNotConnected: 'Not connected',
    setupStandbyMode: 'Awaiting hardware',
    sensorFooterMissing: 'HR / GSR: connect ESP32-S3 or check AI tab',
    sensorFooterReplay: 'HR / GSR: ESP32-S3 logistic model active in AI tab',
    aiHeadlineAlert: 'Discomfort evidence detected',
    aiHeadlineNormal: 'Normal',
    aiSubAlert: 'Skin conductance rose quickly. AI slows motor & narrows ROM — never hard-stops.',
    aiSubNormal: 'Physiological & torque signals inside baseline. Adaptive safety monitoring active.',
    aiColSensors: 'Sensors',
    aiColModel: 'AI discomfort model',
    aiColActuator: 'Actuator response',
    aiSkinLabel: 'GSR',
    aiSkinStatus: 'good contact',
    aiMuscleLabel: 'EMG',
    aiMuscleAlert: 'elevated guarding',
    aiMuscleOk: 'relaxed / nominal',
    aiAngleLabel: 'Angle',
    aiAngleHint: 'AS5600 joint pos.',
    aiCurrentLabel: 'Current',
    aiCurrentHint: '>3 A cuts hard',
    aiGateAlert: 'Gate 60%. Soft alert active.',
    aiGateNormal: 'Gate 60%. Requires 3 s hold.',
    aiPwmLabel: 'Power level (PWM)',
    aiRomLabel: 'Allowed ROM arc',
    aiActNoteAlert: 'Softened: slower, −15° each end',
    aiActNoteNormal: 'No alert — runs as configured',
    aiBtnAdaptive: 'Hold: AI Adaptive',
    aiBtnStop: 'Stop now',
    aiBtnConnect: 'Connect ESP32-S3',
    aiBtnInspect: 'Open AI Agent',
    aiFlexMax: 'Flex max',
    aiExtendMin: 'Extend min',
    aiPowerLevel: 'Power',
    aiSparkLeft: '4 min ago',
    aiSparkRight: 'now',
    aiModelFoot: 'ESP32-S3 3-coeff logistic (10 pilot 7-phase, LOPO AUC 0.86 / 0.80 / 0.55 PT). ML never hard-stops motor.',
  },
  zh: {
    sourceConnectRealtime: '請連接裝置以進行即時監測',
    sourceReplayPrefix: '回放：',
    sourceLiveConnected: '即時硬體連線中',
    sourceLiveWaiting: '即時：尚未連接硬體',
    qLoad: '負載比平常重？',
    qEmg: '肌肉有主動發力？',
    yes: '是',
    no: '否',
    matrix: ['正常', '主動發力', '卡阻 / 過度拉伸', '檢查先後順序'],
    angleLabel: '手肘角度',
    currentLabel: '電流',
    emgTimes: ['肌電', '倍基線'],
    noBaselineTitle: '尚未建立基線',
    noBaselineSub: '請在基線頁錄製 3 次放鬆動作以校準正常力矩。',
    waitingTitle: '等待動作開始',
    waitingSub: '已收到硬體數據，支架開始移動時自動記錄。',
    checkingTitle: '正在確認…',
    checkingSub: '偵測到異常，觀察 1.5 秒後再作結論。',
    normalSub: '電流在正常範圍，肌肉放鬆。',
    missingTitle: '缺少感測數據',
    missingAngleSub: '無法讀取 AS5600 角度感測器。',
    missingCurrentSub: '無法讀取 INA219 電流感測器。',
    holdFlex: '按住屈曲',
    holdExtend: '按住伸展',
    newRun: '新回合',
    releaseToStop: '放開即停。急停掣直接切斷 12 V 電源。',
    hwLocked: '韌體已鎖定推桿，請至設定頁解鎖。',
    play: '播放',
    pause: '暫停',
    replayAgain: '重播',
    slow4: '0.25×',
    slow2: '0.5×',
    normalSpeed: '1× 速度',
    runLabel: '回合',
    openCsv: '開啟 CSV',
    backToDefault: '結束 CSV',
    rowCurrent: '電流',
    rowEmg: '肌電 (EMG)',
    lookWindow: '1.5 秒觀察窗',
    markerLock: '結論',
    ruleUsed: '套用規則',
    baselineReady: '基線已完成',
    baselineEmpty: '尚無基線',
    baselineNeedMore: '次已錄製',
    baselineMin3: '至少需要 3 次',
    baselineThresLoad: '負載門檻 (ΔI)',
    baselineThresEmg: '肌電發力門檻',
    baselineComfortArc: '舒適角度範圍',
    baselineReplayAnim: '重播基線建立',
    baselineRecord: '錄製放鬆回合',
    baselineStopRec: '停止錄製',
    baselineClear: '清除重錄',
    baselineOpenCsv: '開啟 tha_long_*.csv',
    baselineHint: '每位院友每次配戴需重新校準。',
    setupConnect: '連接 USB',
    setupDisconnect: '中斷連線',
    setupConnecting: '連線中…',
    setupReconnect: '重新連線',
    setupConnectedTitle: '硬體已連接',
    setupDisconnectedTitle: '請連接硬體',
    setupConnectingTitle: '正在連線…',
    setupLostTitle: '連線中斷',
    setupSilentTitle: '未收到數據',
    setupAngleZero: '設為 0°',
    setupInvertAngle: '反轉角度',
    setupSoftStop: '軟限位',
    setupM4Pin: 'M4 限位銷孔位',
    setupEmgSite: 'EMG 貼片位置',
    setupStyle: '介面風格',
    setupBicep: '上臂',
    setupForearm: '前臂',
    setupNotConnected: '尚未連接',
    setupStandbyMode: '等待硬體連線',
    sensorFooterMissing: '心率 / 皮電：請切換至 AI 頁或連接 ESP32-S3',
    sensorFooterReplay: '心率 / 皮電：AI 頁正運行 ESP32-S3 模型',
    aiHeadlineAlert: '偵測到不適跡象',
    aiHeadlineNormal: '正常',
    aiSubAlert: '皮膚電導上升加快，AI 自動減慢推桿並收窄範圍，絕不強制硬停。',
    aiSubNormal: '生理與力矩處於正常範圍，持續進行自適應安全監督。',
    aiColSensors: '感測器',
    aiColModel: 'AI 不適預測模型',
    aiColActuator: '支架動作回應',
    aiSkinLabel: '皮電',
    aiSkinStatus: '配戴良好',
    aiMuscleLabel: '肌電',
    aiMuscleAlert: '發力明顯升高',
    aiMuscleOk: '放鬆 / 正常',
    aiAngleLabel: '角度',
    aiAngleHint: 'AS5600 即時角',
    aiCurrentLabel: '電流',
    aiCurrentHint: '超過 3 A 硬停',
    aiGateAlert: '門檻 60%。正發出柔和警告。',
    aiGateNormal: '門檻 60%。需持續 3 秒。',
    aiPwmLabel: '輸出功率 (PWM)',
    aiRomLabel: '允許訓練範圍',
    aiActNoteAlert: '已啟動保護：降速並兩端各縮 15°',
    aiActNoteNormal: '無異常，按設定範圍運行',
    aiBtnAdaptive: '按住：AI 自適應',
    aiBtnStop: '立即停止',
    aiBtnConnect: '連接 ESP32-S3',
    aiBtnInspect: '開啟 AI 監督',
    aiFlexMax: '最大屈曲',
    aiExtendMin: '最小伸展',
    aiPowerLevel: '功率',
    aiSparkLeft: '4 分鐘前',
    aiSparkRight: '現在',
    aiModelFoot: 'ESP32-S3 三係數羅吉斯回歸（LOPO AUC 0.86 / 健康 0.80 / 患者 0.55）。ML 無權硬停電機。',
  },
  vi: {
    sourceConnectRealtime: 'Cần kết nối mạch để chạy theo thời gian thực',
    sourceReplayPrefix: 'Phát lại:',
    sourceLiveConnected: 'Trực tiếp từ mạch',
    sourceLiveWaiting: 'Trực tiếp: chưa nối mạch',
    qLoad: 'Khung có nặng hơn bình thường không?',
    qEmg: 'Cơ có gồng không?',
    yes: 'Có',
    no: 'Không',
    matrix: ['Bình thường', 'Tự gồng', 'Kẹt, hoặc kéo quá mức', 'Xem cái nào tới trước'],
    angleLabel: 'Góc khuỷu',
    currentLabel: 'Dòng điện',
    emgTimes: ['Cơ gấp', 'lần lúc nghỉ'],
    noBaselineTitle: 'Chưa có đường mẫu',
    noBaselineSub: 'Hãy ghi 3 lượt thả lỏng ở màn Baseline để lấy mức bình thường.',
    waitingTitle: 'Đang chờ khung chạy',
    waitingSub: 'Có số từ mạch rồi. Lượt đo bắt đầu khi khung chạy.',
    checkingTitle: 'Đang xem thêm',
    checkingSub: 'Có dấu hiệu lạ. Máy xem thêm 1,5 giây rồi mới kết luận.',
    normalSub: 'Dòng điện nằm trong dải bình thường. Cơ thả lỏng.',
    missingTitle: 'Thiếu số đo',
    missingAngleSub: 'Không đọc được góc (AS5600).',
    missingCurrentSub: 'Không đọc được dòng điện (INA219).',
    holdFlex: 'Giữ để gập',
    holdExtend: 'Giữ để duỗi',
    newRun: 'Lượt mới',
    releaseToStop: 'Nhả ra là dừng. Dừng khẩn cấp: bấm nút dừng cắt nguồn thật.',
    hwLocked: 'Xi lanh đang khóa trong chương trình của mạch.',
    play: 'Chạy',
    pause: 'Dừng',
    replayAgain: 'Xem lại',
    slow4: 'Chậm 4 lần',
    slow2: 'Chậm 2 lần',
    normalSpeed: 'Đúng tốc độ',
    runLabel: 'Lượt',
    openCsv: 'Mở file CSV',
    backToDefault: 'Thoát CSV',
    rowCurrent: 'Dòng điện',
    rowEmg: 'Cơ (EMG)',
    lookWindow: 'xem 1,5 giây',
    markerLock: 'Kết luận',
    ruleUsed: 'Luật đã dùng',
    baselineReady: 'Đã có đường mẫu',
    baselineEmpty: 'Chưa có đường mẫu',
    baselineNeedMore: 'lượt đã ghi',
    baselineMin3: 'Cần ít nhất 3 lượt',
    baselineThresLoad: 'Gọi là nặng hơn khi vượt dải',
    baselineThresEmg: 'Gọi là gồng khi EMG vượt',
    baselineComfortArc: 'Vùng góc thoải mái',
    baselineReplayAnim: 'Xem hình thành lại',
    baselineRecord: 'Ghi lượt thả lỏng',
    baselineStopRec: 'Dừng ghi',
    baselineClear: 'Xóa, ghi lại từ đầu',
    baselineOpenCsv: 'Mở file tha_long_*.csv',
    baselineHint: 'Mỗi người, mỗi lần đeo phải ghi lại.',
    setupConnect: 'Nối mạch',
    setupDisconnect: 'Ngắt mạch',
    setupConnecting: 'Đang nối',
    setupReconnect: 'Nối lại',
    setupConnectedTitle: 'Mạch đã nối',
    setupDisconnectedTitle: 'Nối mạch',
    setupConnectingTitle: 'Đang nối mạch',
    setupLostTitle: 'Mất kết nối',
    setupSilentTitle: 'Mạch im lặng',
    setupAngleZero: 'Đặt góc 0',
    setupInvertAngle: 'Đảo chiều góc',
    setupSoftStop: 'Góc dừng',
    setupM4Pin: 'Chốt M4 cắm ở lỗ',
    setupEmgSite: 'EMG dán ở',
    setupStyle: 'Kiểu',
    setupBicep: 'Bắp tay',
    setupForearm: 'Cẳng tay',
    setupNotConnected: 'Chưa nối',
    setupStandbyMode: 'Chờ kết nối mạch',
    sensorFooterMissing: 'Nhịp tim, GSR: xem mô hình ở tab AI',
    sensorFooterReplay: 'Nhịp tim, GSR: đang chạy mô hình trên ESP32-S3',
    aiHeadlineAlert: 'Có dấu hiệu khó chịu',
    aiHeadlineNormal: 'Bình thường',
    aiSubAlert: 'Da tay ra mồ hôi nhanh hơn. AI cho tay máy chậm lại và tập nhẹ hơn, không bắt dừng.',
    aiSubNormal: 'Tín hiệu sinh lý & lực cản trong ngưỡng an toàn. Giám sát AI đang bật.',
    aiColSensors: 'Cảm biến',
    aiColModel: 'Học máy đoán khó chịu',
    aiColActuator: 'Tay máy làm theo',
    aiSkinLabel: 'Da',
    aiSkinStatus: 'đang đeo tốt',
    aiMuscleLabel: 'Cơ',
    aiMuscleAlert: 'gồng / cảnh báo',
    aiMuscleOk: 'thả lỏng ổn định',
    aiAngleLabel: 'Góc',
    aiAngleHint: 'biết tay đang ở đâu',
    aiCurrentLabel: 'Dòng',
    aiCurrentHint: 'quá 3 A thì tự dừng',
    aiGateAlert: 'Mốc 60%. Đang báo.',
    aiGateNormal: 'Mốc 60%. Vượt 3 giây liền mới báo.',
    aiPwmLabel: 'Mức điện',
    aiRomLabel: 'Tầm tập',
    aiActNoteAlert: 'Khó chịu: chậm lại, bớt 15° mỗi đầu',
    aiActNoteNormal: 'Không có dấu hiệu, chạy như bạn đặt',
    aiBtnAdaptive: 'Giữ để tập, AI tự chỉnh',
    aiBtnStop: 'Dừng ngay',
    aiBtnConnect: 'Nối ESP32-S3',
    aiBtnInspect: 'Mở Trợ lý AI',
    aiFlexMax: 'Gập tới',
    aiExtendMin: 'Duỗi tới',
    aiPowerLevel: 'Mức điện',
    aiSparkLeft: '4 phút trước',
    aiSparkRight: 'bây giờ',
    aiModelFoot: 'Mô hình hồi quy logistic 3 hệ số trên ESP32-S3 (LOPO AUC 0,86 / 0,80 / 0,55 BN). ML không có quyền dừng cứng.',
  },
};
