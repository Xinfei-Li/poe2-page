import { useEffect } from 'react';
import { Arrow } from '../components/artwork/Arrow';
import { AtlasArtwork } from '../components/artwork/AtlasArtwork';
import { Compass } from '../components/artwork/Compass';
import { JourneyArtwork } from '../components/artwork/JourneyArtwork';
import { RegexArtwork } from '../components/artwork/RegexArtwork';
import { TradeArtwork } from '../components/artwork/TradeArtwork';
import { ToolCard } from '../components/ToolCard';
import { chapters, tools } from '../data/navigation';
export default function Home() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id === 'tools' || id === 'top') document.getElementById(id)?.scrollIntoView();
  }, []);
  return (
    <>
      <a className="skip-link" href="#tools">
        跳转到工具目录
      </a>
      <header className="site-header">
        <a className="site-brand" href="/" aria-label="Xinfei 流放者工具站首页">
          <span className="brand-mark">
            <Compass />
          </span>
          <span>
            <strong>XINFEI</strong>
            <small>PATH OF EXILE II</small>
          </span>
        </a>
        <nav aria-label="主导航">
          <a className="nav-current" href="#tools">
            工具目录
          </a>
          <a href="/market/">市集存档</a>
          <a href="/atlas/">异界天赋</a>
          <a href="/poe2_leveling_guide.html">开荒指南</a>
        </nav>
        <span className="header-note">
          <i /> 为流放者而建
        </span>
      </header>
      <main className="site-shell">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">
              <span /> 流放之路 2 · 玩家工具站
            </p>
            <h1 id="hero-title">
              下一场冒险，
              <br />
              <em>从这里开始。</em>
            </h1>
            <p className="hero-description">
              整理交易条件，规划异界天赋，找到你的开荒路线。
              <br className="desktop-break" />
              把准备留在这里，把时间留给冒险。
            </p>
            <a className="hero-link" href="#tools">
              选择你的下一站 <Arrow />
            </a>
          </div>
          <div className="hero-compass" aria-hidden="true">
            <span className="compass-caption">THE EXILE'S COMPANION</span>
            <Compass ornate />
            <span className="compass-caption bottom">PREPARE · EXPLORE · RETURN</span>
          </div>
        </section>
        <section className="tools-section" id="tools" aria-labelledby="tools-title">
          <header className="tools-toolbar">
            <div>
              <span className="section-gem" />
              <h2 id="tools-title">工具目录</h2>
              <span className="toolbar-subtitle">为你的旅程，选择一件趁手的工具。</span>
            </div>
            <span className="tool-count">
              04 <small>DESTINATIONS</small>
            </span>
          </header>
          <div className="tool-grid">
            <ToolCard {...tools.trade} artwork={<TradeArtwork />} />
            <ToolCard {...tools.atlas} artwork={<AtlasArtwork />} />
            <ToolCard {...tools.leveling} artwork={<JourneyArtwork />}>
              <nav className="chapter-links" aria-label="快速进入章节">
                {chapters.map(([numeral, label, url]) => (
                  <a key={url} href={'/' + url}>
                    <span>{numeral}</span>
                    {label}
                  </a>
                ))}
              </nav>
            </ToolCard>
            <ToolCard {...tools.regex} artwork={<RegexArtwork />}>
              <div className="community-credit">
                <span>社区作品</span>
                <span>作者 · 狮子歌哥烦恼风</span>
                <span>
                  在新标签页打开 <Arrow external />
                </span>
              </div>
            </ToolCard>
          </div>
          <div className="directory-footnote">
            <span className="footnote-diamond">◇</span>
            <p>从一份存档、一条路线、一个天赋分支开始。</p>
            <a href="#top" aria-label="回到页面顶部">
              返回顶部 ↑
            </a>
          </div>
        </section>
        <footer className="site-footer">
          <div>
            <a className="footer-brand" href="/">
              POE2<span>.PAGE</span>
            </a>
            <p>玩家制作的非官方工具站。游戏名称及相关素材归 Grinding Gear Games 所有。</p>
          </div>
          <div className="footer-credit">
            <span>开荒指南基于</span>
            <a
              href="https://github.com/domistae/poe2-leveling"
              target="_blank"
              rel="noopener noreferrer"
            >
              domistae / poe2-leveling <Arrow external />
            </a>
            <small>© 2026 domistae · MIT License</small>
          </div>
        </footer>
      </main>
    </>
  );
}
