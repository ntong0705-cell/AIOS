export const DEVTOOLS_TABS = {
  CONTEXT: 'context',
  LAYOUT: 'layout',
  PAYLOAD: 'payload',
  ENV: 'env',
} as const;

export const DEVTOOLS_STRINGS = {
  TRIGGER_LABEL: '内核调试',
  TAB_TITLES: {
    [DEVTOOLS_TABS.CONTEXT]: '对话流',
    [DEVTOOLS_TABS.LAYOUT]: '预设库',
    [DEVTOOLS_TABS.PAYLOAD]: '缓存区',
    [DEVTOOLS_TABS.ENV]: '内核配置',
  },
  CONTEXT: {
    SEARCH_PLACEHOLDER: '搜索...',
    HISTORY_SNAPSHOTS: '历史快照',
    CREATE_SNAPSHOT: '创建',
    NO_SNAPSHOTS: '尚无存档',
    RETURN: '返回',
    SAVE_CHANGES: '保存修改',
    SOURCE_MODE: '源码',
    DONE: '完成',
    INPUT_PLACEHOLDER: '输入指令...',
    SNAPSHOT_NAME_PROMPT: '快照命名:',
    SNAPSHOT_DEFAULT_NAME: '存档_',
    VALIDATION_FAILED: '格式校验失败: 必须包含 systemPrompt (string) 和 messages (array)',
    PARSE_FAILED: 'JSON 解析失败',
  },
  LAYOUT: {
    TITLE: '内置布局预设',
    APPLY: '应用',
    NOTICE: '注意：应用预设将覆盖当前的启动模板。',
  },
  ENV: {
    VISUAL_AID: '视觉辅助',
    GRID_OVERLAY: '网格叠加层',
    GRID_ON: '已开启',
    GRID_OFF: '已关闭',
    KERNEL_SPECS: '内核规格',
    RESOLUTION: '物理分辨率',
    ASPECT_RATIO: '字符长宽比',
    RATIO_VALUE: '1:2 物理像素',
  },
  FOOTER: {
    STATUS_RUNNING: '执行中',
    STATUS_READY: '就绪',
    LATENCY_PREFIX: '耗时: ',
    SPACE_USAGE: '空间占用: ',
    BYTES: ' 字节',
  },
  PLACEHOLDERS: {
    EMPTY_CACHE: '[ 缓存为空 ]',
  },
} as const;

export const LAYOUT_TEMPLATES = [
  {
    name: '文件浏览器',
    category: '系统',
    content: `[ 文件  编辑  查看 ]
------------------------------
| 名称       | 大小  | 类型  |
|------------|-------|-------|
| > 系统     | --    | 目录  |
|   内核     | 128K  | 二进制|
|   用户     | --    | 目录  |
| config.sys | 1K    | 文本  |
------------------------------`,
  },
  {
    name: '窗口堆叠',
    category: '布局',
    content: `  +-----------+
  | 窗口 A    |---+
  |           | B |
  +-----------+   |
      +-----------+`,
  },
  {
    name: '中文字符压力测试',
    category: '调试',
    content: `测试 (Test)
宽字符: 【中】【文】【测】【试】
混合: A【中】B【文】C
边界: 1234567890123456789012345678【测】`,
  },
  {
    name: '高密度网格',
    category: '调试',
    content: Array(10).fill('+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-').join('\n'),
  },
] as const;
