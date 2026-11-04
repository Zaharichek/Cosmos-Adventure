import { ItemStack } from "@minecraft/server"

export const machine_buttons = new Map()

export function setup_ui_button(block, slot, text) {
    const container = block.getComponent('minecraft:inventory').container
    const button = new ItemStack('cosmos:ui_button')
    button.setDynamicProperty("machine", block.location)
    button.setDynamicProperty('slot', slot)
    button.nameTag = text
    container.setItem(slot, button)
}