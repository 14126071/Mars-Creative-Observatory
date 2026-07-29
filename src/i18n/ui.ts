/**
 * i18n UI text dictionary
 * All user-facing UI strings for the Mars Creative Observatory.
 */

export const ui = {
  zh: {
    // Navigation
    nav: {
      home: '首页',
      missions: '任务档案',
      prompts: 'Prompt 库',
      lab: '实验室',
      archive: '档案馆',
      about: '关于',
    },

    // Hero
    hero: {
      greeting: '欢迎来到火星',
      title: 'AI 创作观测站',
      subtitle: '记录人工智能时代，属于个人的视觉实验与创造旅程。',
      cta: '[ 开始探索 ]',
    },

    // Missions
    missions: {
      title: '任务档案',
      subtitle: 'AI 视频创作作品合集',
      viewMission: '查看任务',
      model: '模型',
      category: '分类',
      date: '日期',
      noMissions: '暂无任务记录',
      backToList: '← 返回任务列表',
      videoLink: '视频链接',
      watchVideo: '观看视频',
      creativeNotes: '创作笔记',
    },

    // Prompts
    prompts: {
      title: 'Prompt 数据库',
      subtitle: 'AI 创作指令与实验记录',
      search: '搜索 Prompt...',
      model: '模型',
      allTags: '全部',
      noResults: '没有找到匹配的 Prompt',
      backToList: '← 返回 Prompt 列表',
      promptText: 'Prompt 内容',
    },

    // Footer
    footer: {
      tagline: '火星创作观测站 · 人类 AI 创作档案',
      copyright: '© 2026 Mars Creative Observatory',
    },
  },

  en: {
    // Navigation
    nav: {
      home: 'Home',
      missions: 'Missions',
      prompts: 'Prompts',
      lab: 'Laboratory',
      archive: 'Archive',
      about: 'About',
    },

    // Hero
    hero: {
      greeting: 'WELCOME TO MARS',
      title: 'AI Creative Observatory',
      subtitle: 'A personal archive of AI-generated films, visual experiments and creative journeys.',
      cta: '[ Explore Mission ]',
    },

    // Missions
    missions: {
      title: 'Missions',
      subtitle: 'AI Video Creation Archive',
      viewMission: 'View Mission',
      model: 'Model',
      category: 'Category',
      date: 'Date',
      noMissions: 'No missions found',
      backToList: '← Back to Missions',
      videoLink: 'Video Link',
      watchVideo: 'Watch Video',
      creativeNotes: 'Creative Notes',
    },

    // Prompts
    prompts: {
      title: 'Prompt Database',
      subtitle: 'AI Creation Instructions & Experiments',
      search: 'Search prompts...',
      model: 'Model',
      allTags: 'All',
      noResults: 'No matching prompts found',
      backToList: '← Back to Prompts',
      promptText: 'Prompt',
    },

    // Footer
    footer: {
      tagline: 'Mars Creative Observatory · Human AI Creation Archive',
      copyright: '© 2026 Mars Creative Observatory',
    },
  },
} as const;

export type Locale = keyof typeof ui;
export type UiDict = typeof ui.zh;
