export type SiteConfig = typeof siteConfig;

export const siteConfig = {
  name: "PaperShare",
  description: "资料共享平台 - 分享知识，共同成长",
  navItems: [
    {
      label: "首页",
      href: "/",
    },
    {
      label: "上传资料",
      href: "/upload",
    },
    {
      label: "个人中心",
      href: "/profile",
    },
    {
      label: "聊天室",
      href: "/chat",
    },
     {
      label: "软件下载",
      href: "/downloads",
    },
  ],
  links: {
    github: "https://github.com/papershare",
  },
};
