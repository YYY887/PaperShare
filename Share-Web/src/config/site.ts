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
      label: "关于项目",
      href: "/show",
    },
  ],
  links: {
    github: "https://github.com/YYY887/PaperShare",
  },
};
