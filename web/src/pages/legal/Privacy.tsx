/**
 * 隐私政策：正文取自 docs/legal/PRIVACY.md，按章节静态渲染，不改写法律含义。
 */
import { LegalDoc, Section, SubSection } from './doc';

export default function Privacy() {
  return (
    <LegalDoc
      title="隐私政策"
      intro={
        <>
          版本日期：2026-12-20。本政策适用于「定了 Dingle」（以下简称“本服务”）的当前版本，由「定了 Dingle
          项目组」（维护者：翁成航 / Chenghang Weng，以下简称“项目组”）发布并履行。联系方式：通过项目仓库
          GitHub Issues 联系，
          <a href="https://github.com/W-SING-HUNG/dingle/issues">github.com/W-SING-HUNG/dingle/issues</a>。
        </>
      }
    >
      <Section title="一、收集的个人信息">
        <p>本服务仅收集提供功能所必需的信息，具体范围如下：</p>
        <SubSection title="1. 账号信息">
          <ul>
            <li>
              <strong>邮箱地址</strong>
              ：用于账号标识与登录鉴权；邮箱在服务端唯一存储。当前版本未提供邮箱验证与账号找回流程。
            </li>
            <li>
              <strong>昵称</strong>：由用户在注册或参与决策时填写，用于在决策、空间与分配方案中标识参与者。
            </li>
            <li>
              <strong>头像标识</strong>：存储为配色代号（如 <code>d1</code>–<code>d8</code>
              ），不收集本机照片或社交头像。
            </li>
            <li>
              <strong>口令散列</strong>：登录口令经 scrypt
              哈希后存储，服务端不保存口令明文；任何响应与导出结果中均不包含口令散列字段。
            </li>
            <li>
              <strong>套餐标识与创建时间</strong>：记录用户套餐档位与账号创建时间，用于账号状态展示。
            </li>
          </ul>
        </SubSection>
        <SubSection title="2. 决策与参与记录">
          <ul>
            <li>
              <strong>选票内容</strong>
              ：参与者提交的表决数据，按投票方法分别为单选选项、批准选项集合、排序序列、评分、预算投票或赞成/反对/弃权。
            </li>
            <li>
              <strong>参与信息</strong>：参与者标识、加入时间、改票记录与修订版本。
            </li>
            <li>
              <strong>决策设置</strong>
              ：标题、描述、选项、匿名方式、截止时间、可见性、通过门槛、法定人数等发起人提交的配置。
            </li>
          </ul>
        </SubSection>
        <SubSection title="3. 分配与排班记录">
          <ul>
            <li>
              <strong>分账方案</strong>：成员标识、各项支出、付款人、参与范围与分摊结果。
            </li>
            <li>
              <strong>排班方案</strong>：成员、时间槽位、需求人数、技能要求、可用性（可 / 优先 / 避开 /
              不行）与排班结果。
            </li>
          </ul>
        </SubSection>
        <SubSection title="4. 运行与安全记录">
          <ul>
            <li>
              <strong>操作审计记录</strong>
              ：服务端记录操作类型、关联对象、操作时间与操作者标识，用于追溯与安全排查。
            </li>
            <li>
              <strong>请求来源标识</strong>：服务端在实施限流时识别请求来源 IP 与请求头；当前版本不将 IP
              写入持久化日志，不形成可长期关联的访问记录。
            </li>
          </ul>
        </SubSection>
      </Section>

      <Section title="二、信息的使用目的">
        <p>本服务收集的信息用于以下用途：</p>
        <ol>
          <li>提供投票、表决、公平分配与约束排班功能，并计算可复核的结果与凭据。</li>
          <li>维护账号身份与参与状态，支撑空间成员管理与邀请加入流程。</li>
          <li>实施安全防护，包括跨站请求校验、越权访问校验、请求频率限制与原型污染防护。</li>
          <li>
            生成公开的聚合统计（如决策数量、参与率、方法分布、办结耗时中位数），聚合结果不对应到具体个人。
          </li>
          <li>排查运行故障与审计操作记录。</li>
        </ol>
        <p>除上述用途外，本服务不将个人信息用于定向广告或第三方画像。</p>
      </Section>

      <Section title="三、信息存储位置与期限">
        <ul>
          <li>
            <strong>存储位置</strong>：当前版本全部数据存储于运行本服务的服务器本机 SQLite 单文件数据库（WAL
            模式），不使用第三方云数据库、外部内容分发网络或第三方分析 / 广告 SDK。
          </li>
          <li>
            <strong>保留期限</strong>
            ：账号及其归属的决策、分账、排班与审计记录在账号存续期间保留；用户注销账号后，对应个人信息按第五节流程删除。选票与参与记录在其关联决策存续期间保留；决策删除后，关联选票与参与记录一并删除。
          </li>
          <li>
            <strong>备份</strong>：备份由服务端脚本通过 <code>VACUUM INTO</code>{' '}
            生成一致性快照，保留份数由部署配置设定；备份文件与主库同属服务器本机受控目录。
          </li>
        </ul>
      </Section>

      <Section title="四、信息的共享与披露">
        <ul>
          <li>
            <strong>参与者之间</strong>
            ：除发起人在决策设置中选择“公开身份”外，系统不向其他参与者返回“谁投了什么”；伪名与完全匿名模式下，凭据导出中的参与者标识与决策绑定生成伪名，不还原为账号身份。
          </li>
          <li>
            <strong>第三方之间</strong>
            ：本服务不向第三方出售、出租或以其他方式共享个人信息；当前版本不存在第三方数据接收者。
          </li>
          <li>
            <strong>依法披露</strong>
            ：仅在依据适用法律法规、法定程序或主管机关强制性要求时，按法定范围提供必要信息。
          </li>
        </ul>
      </Section>

      <Section title="五、用户权利">
        <SubSection title="1. 数据导出">
          <p>
            用户可通过账号页调用导出接口 <code>POST /api/me/export</code>
            ，获取本人数据的 JSON
            副本，范围包括：账号资料、所属空间、发起的决策、参与记录、选票、分账方案、排班方案与操作审计记录。导出文件不包含口令散列。
          </p>
        </SubSection>
        <SubSection title="2. 账号注销">
          <p>
            用户可通过账号页调用 <code>DELETE /api/me</code>
            提交注销，经二次确认后删除账号及其归属的决策、分账、排班与关联记录。注销完成后，该账号不再可登录；无法恢复。
          </p>
        </SubSection>
        <SubSection title="3. 更正与访问">
          <p>用户可在账号资料页修改昵称与头像标识；对本人参与记录的访问通过对应决策、分账或排班页面进行。</p>
        </SubSection>
      </Section>

      <Section title="六、未成年人">
        <p>
          当前版本未内置年龄校验环节。面向班级、社团等涉及未成年人的使用场景，未成年人个人信息的收集范围、监护人同意规则与留存期限，依据适用法律法规执行。在专项规则完成前，不收集未成年人的敏感个人信息。
        </p>
      </Section>

      <Section title="七、政策更新">
        <p>
          本政策随版本更新修订，修订内容在服务内相应页面公示。涉及收集范围或使用目的发生重大变化时，将在变更生效前提供说明。
        </p>
      </Section>

      <Section title="八、联系我们">
        <p>
          隐私相关问题可通过项目仓库 GitHub Issues 联系项目组：
          <a href="https://github.com/W-SING-HUNG/dingle/issues">github.com/W-SING-HUNG/dingle/issues</a>。
        </p>
      </Section>
    </LegalDoc>
  );
}
