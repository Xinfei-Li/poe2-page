import { NavigationIcon } from './NavigationIcon';
import '../styles/navigation-footer.css';

export function NavigationFooter() {
  return (
    <footer className="navigation-footer navigation-footer--with-disclosure">
      <span>
        Poe2.page <span className="footer-divider">/</span> 非官方玩家导航
      </span>
      <a
        className="owner-channel"
        href="https://space.bilibili.com/143541859"
        target="_blank"
        rel="noopener noreferrer"
      >
        <NavigationIcon name="video" />
        B站:墨客Mok3
        <NavigationIcon name="arrow" />
      </a>
      <details className="navigation-disclosure">
        <summary>收录说明</summary>
        <div className="navigation-disclosure-content">
          <p>
            「常用网站」及由此加入「最爱」的条目为第三方资源，由各自作者或运营者独立维护，与本站无隶属或合作关系。本站仅提供链接导航，收录不代表对其内容、服务或安全性的保证。
          </p>
          <p>因无法持续核验下载文件的安全性，原则上不推荐需下载运行可执行程序的第三方资源。</p>
        </div>
      </details>
    </footer>
  );
}
