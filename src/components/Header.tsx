import { Logo } from './Logo'

export function Header({ title, detail }: { title: string; detail?: string }) {
  return (
    <header className="header between">
      <div>
        <h1 className="title">{title}</h1>
        {detail && <p className="muted">{detail}</p>}
      </div>
      <Logo size={40} />
    </header>
  )
}
