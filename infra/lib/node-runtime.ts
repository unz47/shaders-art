import type { IAspect } from "aws-cdk-lib";
import { CfnFunction, Runtime } from "aws-cdk-lib/aws-lambda";
import type { IConstruct } from "constructs";

/**
 * nodejs22.x の Lambda を nodejs24.x にそろえる(Lambda の Node.js 22 は 2027-05-30 にサポート終了)。
 *
 * cdk-nextjs-standalone は、作る Lambda のランタイムを nodejs22.x に固定している(4.3.6 でも同じ)。
 * 上書きの口は関数ごとにばらばらで、署名用の Lambda@Edge は us-east-1 の別スタックに作られるので、
 * bin/shaders-art.ts でアプリ全体にまとめて当てる。ライブラリが 24 以降に上がったら消してよい。
 */
export class UpgradeNode22Runtime implements IAspect {
  visit(node: IConstruct): void {
    if (node instanceof CfnFunction && node.runtime === Runtime.NODEJS_22_X.name) {
      node.runtime = Runtime.NODEJS_24_X.name;
    }
  }
}
