# week13 Lean 4 + minilib 學習筆記
資工四 | 111210529 | 陳宏傑  

[練習例子示範網站(部署到 Cloudflare Pages)](https://lean-proof-lab.pages.dev/)

這週主要用 AI 搭配 `lean-minilib` 摸一下 Lean 4，順便整理一下自己看懂的東西：Lean 到底在證明什麼、實際寫起來長怎樣，還有為什麼跑完那些指令就算證明完了。

## Lean 到底在證明什麼

以前寫離散或線代證明，都是在紙上寫推導給人看。剛開始寫 Lean 的時候有點轉不過來，後來用寫程式的角度想就通了：Lean 根本不是在讀數學文字，它其實就是在做型別檢查。

簡單對應一下：
- 命題 = 型別  
- 證明 = 符合那個型別的值或函式

比方說要證明 `P → Q`，在 Lean 裡面它就是一個函式型別。只要你寫得出一個函式，吃進一個 `P`、吐出一個 `Q`，而且型別對得上，這個定理就算成立。

## 實際練習的幾個例子

### 1. 且（And）的交換律：`P ∧ Q → Q ∧ P`
這題最直觀，就是把原本的 pair 拆開再反過來組回去。

```lean
theorem and_comm_demo (P Q : Prop) : P ∧ Q → Q ∧ P := by
  intro h          -- 假設拿到一個 h : P ∧ Q
  cases h with     -- 把 h 拆開
  | intro hp hq => -- 拿到 hp : P 跟 hq : Q
    exact ⟨hq, hp⟩ -- 換個順序組回去就好
```

### 2. 或（Or）的交換律：`P ∨ Q → Q ∨ P`
`∨` 寫起來很像程式裡的 enum（tagged union），要分情況討論左邊還是右邊成立。

```lean
theorem or_comm_demo (P Q : Prop) : P ∨ Q → Q ∨ P := by
  intro h
  cases h with
  | inl hp => exact Or.inr hp -- 如果原本是左邊 (P) 成立，那在 Q ∨ P 裡就是右邊
  | inr hq => exact Or.inl hq -- 反之亦然
```

### 3. 逆否命題：`(P → Q) → (¬Q → ¬P)`
這題一開始比較容易卡住，後來才知道在 Lean 裡，`¬P` 其實就是 `P → False` 的簡寫（假設 P 成立會推出矛盾）。懂了這點之後就跟寫一般函式呼叫一樣：

```lean
theorem contrapositive_demo (P Q : Prop) : (P → Q) → (¬Q → ¬P) := by
  intro hpq hnq hp -- 因為 ¬P 是 P → False，所以可以順手把 hp : P 也 intro 進來
  apply hnq        -- hnq 是 Q → False，所以目標從 False 變成要生出一個 Q
  exact hpq hp     -- 把 hp 丟進 hpq 就得到 Q 了
```

### 4. 自然數歸納法：`0 + n = n`
如果是 `n + 0 = n`，因為 Lean 的加法是對第二個參數做遞迴定義的，直接寫 `rfl` 就能過；但 `0 + n = n` 沒辦法直接化簡，就得乖乖用歸納法拆開：

```lean
theorem zero_add_demo (n : Nat) : 0 + n = n := by
  induction n with
  | zero =>
    rfl -- 0 + 0 = 0，直接成立
  | succ k ih =>
    -- ih 是歸納假設 (0 + k = k)，用 rw 把目標改寫掉
    rw [Nat.add_succ, ih]
```

## 為什麼這樣就算證明完畢？

剛開始寫的時候會覺得，我只是在 `by` 裡面打幾行 `intro`、`cases`、`rw`，右邊 Infoview 跳個 `No goals`，這樣真的就代表數學上 100% 沒漏洞嗎？

查了一下才發現，我們在 `by` 裡面寫的這些指令（Tactics）其實只是工具，幫我們把大目標一步步拆小，最後在底層拼出一整段完整的證明程式碼。跳出 `No goals` 代表所有分支都填滿了。

真正把關的是 Lean 底層的 Kernel。它不管你中間用什麼指令，也不管這段是不是 AI 幫你寫的，它只會把最後拼出來的東西拿去跑一次型別檢查。只要檔案沒報紅字，而且裡面沒有偷塞 `sorry`（跳過證明用的），就代表推導過程在公理系統下完全正確。想確認的話也可以在檔案最後加一行 `#print axioms 定理名稱`，看它有沒有偷偷用到什麼奇怪的公理。

## 搭配 AI 和 minilib 的一點心得

這次搭配 AI 和 `minilib` 摸 Lean 4 其實比想像中順手。平常問 AI 數學或寫 code 它有時候會亂掰，但在 Lean 裡編譯器直接幫你當裁判，只要邏輯跳太快或語法不對馬上就報紅字；加上 `minilib` 的電子書版本比較舊，遇到跑不動的寫法就直接把報錯跟右邊 Infoview 的狀態貼給 AI，請它轉成新版語法順便解釋每一步改了什麼，讀起來快很多。實際寫下來最有感的是，以前手寫數學證明太簡單的地方都可以寫個「顯然」帶過，但在 Lean 裡面完全沒辦法偷懶，連 `n + 0 = n` 跟 `0 + n = n` 都會因為底層遞迴定義的方向不同，一個 `rfl` 就過、另一個卻要乖乖寫歸納法，雖然一開始覺得很囉唆，但寫久了反而會把原本模糊的定義看得很清楚。而且右邊的 Infoview 用起來滿像在開 debugger，游標移到哪就能看到現在手上有什麼條件、還剩什麼目標要證，對平常習慣寫程式的人來說，從 `minilib` 這種精簡的東西起步，搭配這種即時回饋，比硬啃課本證明好上手很多。
