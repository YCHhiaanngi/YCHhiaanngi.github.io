使用WebGL和Three.js实现实时渲染


镜头一:
宇宙深空背景
中央出现一个代码块
```typescript
function collatz(n: number): boolean {
    while (n !== 1) {
        if (n % 2 === 0) n = n / 2;
        else n = n * 3 + 1;
    }
    return true;
}
```
光标出现,在第一行前面加了一句注释
```typescript
// Wait, will it work?
function collatz(n: number): boolean {
```

光标停顿一段时间

镜头2:
正整数以螺旋状排列在网格上，然后开始步进循环，如果这个数下一步就会变成树上的某一个节点，会被吸附到树上，用亮度高低表示子树的重量
最开始1被点亮,然后是2,4......速度越来越快
最后镜头不断拉远,显示出一片混沌的网络

镜头3:
背景虚化,出现标题:
```
YCHhiaanngi 个人站点
[超链接:主页] [超链接:关于] [超链接:友情链接]
```