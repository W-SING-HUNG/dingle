/**
 * 数据处理与 Cookie 说明：正文取自 docs/legal/DATA-AND-COOKIES.md，按章节静态渲染。
 */
import { LegalDoc, Section, SubSection } from './doc';

export default function DataCookies() {
  return (
    <LegalDoc
      title="数据处理与 Cookie 说明"
      intro={
        <>
          版本日期：2026-12-20。本说明对应「定了 Dingle」当前版本的实现事实，
          数据存储、日志、备份与删除口径以服务端代码与部署脚本为准。联系方式：通过项目仓库 GitHub Issues
          联系，
          <a href="https://github.com/W-SING-HUNG/dingle/issues">github.com/W-SING-HUNG/dingle/issues</a>。
        </>
      }
    >
      <Section title="一、数据存储位置">
        <ol>
          <li>
            当前版本全部业务数据存储于运行本服务的服务器本机 SQLite 单文件数据库（WAL
            模式），数据库文件位于服务部署目录下的 <code>data/</code> 目录。
          </li>
          <li>
            WAL 模式下运行时由主库文件、<code>-wal</code> 预写日志文件与 <code>-shm</code>
            共享内存文件组成一组；三个文件须一并备份与恢复，单独复制主库存在取得不一致状态的风险。
          </li>
          <li>
            本服务不使用第三方云数据库、外部内容分发网络（CDN），不接入第三方分析、广告或行为统计
            SDK；页面引用的图标、清单与分享图均为服务端自身资源。
          </li>
        </ol>
      </Section>

      <Section title="二、Cookie 与本地存储清单">
        <SubSection title="1. 会话 Cookie">
          <table className="legal-table">
            <tbody>
              <tr>
                <th scope="row">Cookie 名称</th>
                <td>
                  <code>dg_sid</code>
                </td>
              </tr>
              <tr>
                <th scope="row">用途</th>
                <td>标识已登录账号的会话，用于鉴权与保持登录状态</td>
              </tr>
              <tr>
                <th scope="row">属性</th>
                <td>
                  <code>HttpOnly</code>（页面脚本不可读取，降低 XSS 窃取会话的风险）；
                  <code>SameSite=Lax</code>
                  （限制跨站携带）；路径为 <code>/</code>
                </td>
              </tr>
              <tr>
                <th scope="row">安全标记</th>
                <td>
                  <code>Secure</code> 标记由环境变量 <code>DINGLE_COOKIE_SECURE</code> 控制：设为{' '}
                  <code>1</code> 时置 <code>Secure</code>，设为 <code>0</code> 时关闭；留空时，仅当{' '}
                  <code>DINGLE_TRUST_PROXY=1</code> 且反代透传的 <code>X-Forwarded-Proto</code> 为{' '}
                  <code>https</code> 时才置 <code>Secure</code>。本地 HTTP 默认不置 <code>Secure</code>
                </td>
              </tr>
              <tr>
                <th scope="row">有效期</th>
                <td>会话建立后 30 天；服务端会话记录与 Cookie 同时失效</td>
              </tr>
            </tbody>
          </table>
        </SubSection>

        <SubSection title="2. 游客身份 Cookie">
          <table className="legal-table">
            <tbody>
              <tr>
                <th scope="row">Cookie 名称</th>
                <td>
                  <code>dg_gid</code>
                </td>
              </tr>
              <tr>
                <th scope="row">用途</th>
                <td>标识免注册参与者的临时身份，用于保留已提交的选票与参与记录</td>
              </tr>
              <tr>
                <th scope="row">属性</th>
                <td>
                  <code>HttpOnly</code>；<code>SameSite=Lax</code>
                </td>
              </tr>
              <tr>
                <th scope="row">有效期</th>
                <td>365 天；过期后该临时身份下未绑定账号的记录不再可追溯</td>
              </tr>
            </tbody>
          </table>
        </SubSection>

        <SubSection title="3. 浏览器本地存储">
          <table className="legal-table">
            <thead>
              <tr>
                <th scope="col">存储项</th>
                <th scope="col">键名</th>
                <th scope="col">用途</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>localStorage</td>
                <td>
                  <code>dingle:theme</code>
                </td>
                <td>保存主题偏好（浅色 / 深色 / 跟随系统），下次访问时恢复</td>
              </tr>
              <tr>
                <td>localStorage</td>
                <td>
                  <code>dingle:guest-name</code>
                </td>
                <td>记忆访客昵称，下次参与时回填</td>
              </tr>
              <tr>
                <td>localStorage</td>
                <td>
                  <code>dingle:new-decision:draft</code>
                </td>
                <td>保存新建决策的草稿，离开页面后可还原</td>
              </tr>
              <tr>
                <td>内存事件</td>
                <td>
                  <code>dingle:route</code>
                </td>
                <td>前端路由切换的页面内通信，不写入持久化存储，不跨页面保留</td>
              </tr>
            </tbody>
          </table>
        </SubSection>

        <SubSection title="4. Cookie 管理">
          <p>
            用户可通过浏览器设置清除或拒绝 Cookie；清除会话 Cookie 后需重新登录，拒绝游客 Cookie
            后，未注册参与者的选票将无法在同一浏览器内追溯。除上述 Cookie 与 localStorage
            项外，本服务不在浏览器侧写入其他持久化标识。
          </p>
        </SubSection>
      </Section>

      <Section title="三、日志与审计记录">
        <SubSection title="1. 持久化记录">
          <p>
            服务端在数据库内维护操作审计记录，字段包括：操作类型、关联对象类型与标识、操作时间、操作者标识。该记录用于功能追溯与安全排查，不记录持久化的访问
            IP。
          </p>
        </SubSection>
        <SubSection title="2. 请求来源标识">
          <p>
            服务端在实施频率限制时识别请求来源 IP 与请求头；当前版本不将 IP
            写入持久化日志，不在服务端形成可长期关联的个人访问档案。经反向代理部署时，代理须按受信代理配置转发来源信息。
          </p>
        </SubSection>
        <SubSection title="3. 运行日志">
          <p>
            运行日志输出至服务进程的标准输出与标准错误流，不单独写入应用数据库；日志的采集、轮转与保留期限由部署环境的主机配置决定。当前版本未实现基于持久化日志的访问统计功能。
          </p>
        </SubSection>
      </Section>

      <Section title="四、备份策略">
        <ol>
          <li>
            备份由部署目录下的 <code>deploy/backup.sh</code> 执行：通过 SQLite <code>VACUUM INTO</code>
            生成一致性快照，备份文件经过 <code>integrity_check</code> 校验后归档。
          </li>
          <li>
            备份保留份数由部署环境变量设定（默认保留最近 7
            份），超出份数的旧备份按顺序清理；备份文件与主库同属服务器本机受控目录。
          </li>
          <li>
            恢复由 <code>deploy/restore.sh</code>{' '}
            执行：恢复前自动对现有数据库留一份临时快照，校验通过后回写；强制恢复通过显式环境变量开启，避免误覆盖。
          </li>
        </ol>
      </Section>

      <Section title="五、数据导出与删除流程">
        <SubSection title="1. 数据导出">
          <p>
            登录用户通过账号页调用 <code>POST /api/me/export</code>
            获取本人数据 JSON
            副本，范围包括：账号资料、所属空间、发起的决策、参与记录、选票、分账方案、排班方案与操作审计记录。导出结果不包含口令散列。
          </p>
        </SubSection>
        <SubSection title="2. 账号注销与数据删除">
          <p>
            通过 <code>DELETE /api/me</code>
            提交注销，经二次确认后删除账号及其归属的决策、分账、排班与关联记录；注销完成后账号不可恢复。决策被发起人删除时，其关联选票与参与记录一并删除。
          </p>
        </SubSection>
        <SubSection title="3. 备份中的残留">
          <p>
            保留期限内的归档备份仍可能包含注销前的数据；备份过期清理后，对应数据不再保留。恢复旧备份会同时回滚其中的历史记录。
          </p>
        </SubSection>
      </Section>

      <Section title="六、第三方接收者">
        <p>
          当前版本不存在向第三方共享个人信息的安排，不存在第三方数据接收者。后续如接入邮件通知、第三方登录或分析服务，将在本说明与隐私政策中补充接收者名称、联系方式、处理目的与信息范围。
        </p>
      </Section>

      <Section title="七、本说明的更新">
        <p>
          本说明随版本更新修订，修订内容在本页面公示并与隐私政策同步；涉及 Cookie
          类型、用途或留存期限变化的，在变更生效前提供说明。
        </p>
      </Section>
    </LegalDoc>
  );
}
