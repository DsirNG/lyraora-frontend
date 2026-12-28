import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ModelPreview from "./ModelPreview";
import { agentConversationService as api } from "../services/agentConversationService";

vi.mock("react-i18next", () => ({ initReactI18next:{type:"3rdParty",init:()=>{}}, useTranslation: () => ({ t:key => key }) }));
vi.mock("@shared/hooks/useToast", () => ({useToast:()=>({success:vi.fn(),error:vi.fn()})}));
vi.mock("@shared/ui/forms/CustomSelect", () => ({default:({options,onChange}) =>
    <button onClick={()=>onChange(options[0].value)}>{options[0].label}</button>}));
vi.mock("../services/agentConversationService",()=>({agentConversationService:{
    exportModel:vi.fn(),projects:vi.fn(),saveProjectDocument:vi.fn(),
}}));
vi.mock("./modelScene",()=>({mountModel:async()=>({dimensions:"80 × 60 × 6",dispose:vi.fn()})}));
it("loads a GLB, downloads STL, and saves a new project document",async()=>{
    const code = '{"parts":[{"shape":"box","size":[80,60,6]}]}';
    api.exportModel.mockResolvedValue(new ArrayBuffer(120));
    api.projects.mockResolvedValue({items:[{id:3,name:"CAD"}]});
    const click = vi.spyOn(HTMLAnchorElement.prototype,"click").mockImplementation(()=>{});
    const original = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL=vi.fn();
    URL.createObjectURL=vi.fn(()=>"blob:model");
    try {
        render(<ModelPreview code={code}/>);
        await screen.findByText(/80 × 60 × 6/);
        expect(api.exportModel).toHaveBeenCalledWith(JSON.parse(code),"glb",expect.anything());
        fireEvent.click(screen.getByRole("button",{name:"blog.agentChat.artifactDownload"}));
        fireEvent.click(screen.getByRole("menuitem",{name:"STL"}));
        await waitFor(()=>expect(click).toHaveBeenCalledOnce());
        expect(api.exportModel).toHaveBeenCalledWith(JSON.parse(code),"stl");
        fireEvent.click(screen.getByText("blog.agentChat.model3d.project"));
        fireEvent.click(await screen.findByText("CAD"));
        fireEvent.click(screen.getByText("blog.agentChat.model3d.save"));
        await waitFor(()=>expect(api.saveProjectDocument).toHaveBeenCalledWith(3,expect.objectContaining({expectedVersion:0,content:code})));
    } finally { click.mockRestore(); URL.createObjectURL=original; URL.revokeObjectURL=revoke; }
});
